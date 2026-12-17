import { PIPELINE_EXAMPLE } from './pipeline-yaml'

export type PipelineTemplateId = 'example' | 'branch-deploy' | 'promote-tag'

/**
 * Creates (or reuses) the same tag in both repos: `<prefix>-<years>-<month>-<seq>`,
 * seq = highest of the month in either repo + 1. POSIX sh only (servers may run dash).
 */
const TAG_BOTH_REPOS = `cd "$API_DIR" && git fetch -q --tags origin
cd "$FRONT_DIR" && git fetch -q --tags origin
for t in $(cd "$API_DIR" && git tag --points-at "$API_SHA" -l "$TAG_PREFIX-*"); do
  if [ "$(cd "$FRONT_DIR" && git rev-parse -q --verify "refs/tags/$t^{commit}")" = "$FRONT_SHA" ]; then
    echo "Already tagged: $t"
    echo "tag=$t" >> "$NORTH_OUTPUT"
    exit 0
  fi
done
BASE="$TAG_PREFIX-$TAG_YEARS-$(date +%m)"
LAST=$( (cd "$API_DIR" && git tag -l "$BASE-*"; cd "$FRONT_DIR" && git tag -l "$BASE-*") | sed -E 's/.*-([0-9]+)$/\\1/' | sort -n | tail -1)
TAG="$BASE-$(printf '%03d' "$(expr "\${LAST:-0}" + 1)")"
cd "$API_DIR" && git tag "$TAG" "$API_SHA" && git push -q origin "$TAG"
cd "$FRONT_DIR" && git tag "$TAG" "$FRONT_SHA" && git push -q origin "$TAG"
echo "Created $TAG"
echo "tag=$TAG" >> "$NORTH_OUTPUT"`

const indent = (text: string, spaces: number): string =>
  text
    .split('\n')
    .map((l) => (l ? ' '.repeat(spaces) + l : l))
    .join('\n')

/**
 * Deploys a branch (develop on dev, release on every homologation server),
 * then tags what was deployed. Runs alone when a new commit lands.
 */
const BRANCH_DEPLOY = `name: Deploy release (homologation)
on:
  manual: true
  poll:
    runs-on: homolog-server
    path: /var/www/html/wms-api
    branch: release
    interval-minutes: 5
env:
  BRANCH: release
  TAG_PREFIX: release
  TAG_YEARS: "4"
  API_DIR: /var/www/html/wms-api
  FRONT_DIR: /var/www/html/wms-app
  API_CONTAINER: wms-api-php-wms-1
jobs:
  api:
    name: API
    runs-on: [homolog-server]
    steps:
      - name: Update code
        run: cd "$API_DIR" && git fetch -q origin && git checkout -q "$BRANCH" && git pull --ff-only origin "$BRANCH"
      - name: Migrate
        run: sudo docker exec "$API_CONTAINER" php artisan migrate --force
      - name: Parameters
        run: sudo docker exec "$API_CONTAINER" php artisan command:parameters
      - name: Route cache
        run: sudo docker exec "$API_CONTAINER" php artisan route:cache
      - name: Record commit
        run: echo "sha=$(cd "$API_DIR" && git rev-parse HEAD)" >> "$NORTH_OUTPUT"
  front:
    name: Front
    needs: api
    runs-on: [homolog-server]
    steps:
      - name: Update code
        run: cd "$FRONT_DIR" && git fetch -q origin && git checkout -q "$BRANCH" && git pull --ff-only origin "$BRANCH"
      - name: Build and restart
        run: cd "$FRONT_DIR" && docker compose -f docker-compose.prod.yml up --build -d
      - name: Record commit
        run: echo "sha=$(cd "$FRONT_DIR" && git rev-parse HEAD)" >> "$NORTH_OUTPUT"
  tag:
    name: Tag
    needs: [api, front]
    runs-on: homolog-server
    steps:
      - name: Tag both repos
        env:
          API_SHA: \${{ needs.api.outputs.sha }}
          FRONT_SHA: \${{ needs.front.outputs.sha }}
        run: |
${indent(TAG_BOTH_REPOS, 10)}
`

/**
 * Production: read what the client's homologation runs, approve, tag
 * `prod-<client>-<release suffix>` on those commits, back up, check out the tag.
 */
const PROMOTE_TAG = `name: Deploy production (from homologation)
inputs:
  client:
    description: Client
    options: [client-a, client-b]
env:
  TAG_YEARS: "4"
  API_DIR: /var/www/html/wms-api
  FRONT_DIR: /var/www/html/wms-app
  API_CONTAINER: wms-api-php-wms-1
  # Database backup before migrate (adjust to the server)
  DB_CONTAINER: wms-db
  DB_NAME: wms
  DB_USER: postgres
  BACKUP_DIR: /var/backups/wms
jobs:
  read:
    name: Read homologation
    runs-on: \${{ inputs.client }}-homolog
    steps:
      - name: Commits and release tag running in homologation
        run: |
          API_SHA=$(cd "$API_DIR" && git rev-parse HEAD)
          FRONT_SHA=$(cd "$FRONT_DIR" && git rev-parse HEAD)
          cd "$API_DIR" && git fetch -q --tags origin
          REL=$(git tag --points-at "$API_SHA" -l 'release-*' | sort | tail -1)
          if [ -z "$REL" ]; then echo "The API in homologation is not on a release-* tag"; exit 1; fi
          cd "$FRONT_DIR" && git fetch -q --tags origin
          if [ "$(git rev-parse -q --verify "refs/tags/$REL^{commit}")" != "$FRONT_SHA" ]; then
            echo "The front in homologation is not on $REL"; exit 1
          fi
          echo "Homologation runs $REL"
          # Suggest prod-<client>-<release number>; if that number is taken in production, the next free one.
          tags() { (cd "$API_DIR" && git tag -l "$1"; cd "$FRONT_DIR" && git tag -l "$1") | sort -u; }
          SUFFIX=\${REL#release-}
          YM=\${SUFFIX%-*}
          NUM=\${SUFFIX##*-}
          CLIENT="\${{ inputs.client }}"
          TAG="prod-$CLIENT-$SUFFIX"
          SAME=$(cd "$API_DIR" && git tag --points-at "$API_SHA" -l "prod-$CLIENT-*" | sort | tail -1)
          if [ -n "$SAME" ]; then
            TAG="$SAME"
            echo "Already tagged for $CLIENT: $TAG"
          elif [ -n "$(tags "prod-*-$YM-$NUM")" ]; then
            LAST=$(tags "prod-*-$YM-*" | sed -E 's/.*-([0-9]+)$/\\1/' | sort -n | tail -1)
            TAG="prod-$CLIENT-$YM-$(printf '%03d' "$(expr "$LAST" + 1)")"
            echo "$NUM is already used in production: suggesting $TAG"
          fi
          echo "api_sha=$API_SHA" >> "$NORTH_OUTPUT"
          echo "front_sha=$FRONT_SHA" >> "$NORTH_OUTPUT"
          echo "release=$REL" >> "$NORTH_OUTPUT"
          echo "tag=$TAG" >> "$NORTH_OUTPUT"
  tag:
    name: Production tag
    needs: read
    approval:
      message: |
        Client:  \${{ inputs.client }}
        Release: \${{ needs.read.outputs.release }}
        API:     \${{ needs.read.outputs.api_sha }}
        Front:   \${{ needs.read.outputs.front_sha }}
      edit:
        name: tag
        label: Production tag
        value: \${{ needs.read.outputs.tag }}
        pattern: ^prod-[a-z0-9-]+-[0-9]+-[0-9]{2}-[0-9]{3}$
    runs-on: \${{ inputs.client }}-homolog
    env:
      TAG: \${{ approval.tag }}
      API_SHA: \${{ needs.read.outputs.api_sha }}
      FRONT_SHA: \${{ needs.read.outputs.front_sha }}
    steps:
      - name: Tag API
        run: |
          cd "$API_DIR"
          if git rev-parse -q --verify "refs/tags/$TAG" >/dev/null; then
            [ "$(git rev-parse "$TAG^{commit}")" = "$API_SHA" ] || { echo "$TAG already exists on another commit"; exit 1; }
          else
            git tag "$TAG" "$API_SHA"
          fi
          git push -q origin "$TAG"
      - name: Tag front
        run: |
          cd "$FRONT_DIR"
          if git rev-parse -q --verify "refs/tags/$TAG" >/dev/null; then
            [ "$(git rev-parse "$TAG^{commit}")" = "$FRONT_SHA" ] || { echo "$TAG already exists on another commit"; exit 1; }
          else
            git tag "$TAG" "$FRONT_SHA"
          fi
          git push -q origin "$TAG"
  api:
    name: API
    needs: [tag]
    runs-on: \${{ inputs.client }}-prod
    env:
      TAG: \${{ needs.tag.outputs.tag }}
    steps:
      - name: Database backup (validated)
        run: |
          mkdir -p "$BACKUP_DIR"
          FILE="$BACKUP_DIR/$DB_NAME-$(date +%Y%m%d-%H%M%S)-before-$TAG.dump"
          sudo docker exec "$DB_CONTAINER" pg_dump -U "$DB_USER" -Fc "$DB_NAME" > "$FILE"
          test -s "$FILE"
          sudo docker exec -i "$DB_CONTAINER" pg_restore -l < "$FILE" > /dev/null
          echo "Backup OK: $FILE ($(du -h "$FILE" | cut -f1))"
      - name: Check out tag
        run: cd "$API_DIR" && git fetch -q --tags origin && git checkout -q "$TAG"
      - name: Migrate
        run: sudo docker exec "$API_CONTAINER" php artisan migrate --force
      - name: Parameters
        run: sudo docker exec "$API_CONTAINER" php artisan command:parameters
      - name: Route cache
        run: sudo docker exec "$API_CONTAINER" php artisan route:cache
  front:
    name: Front
    needs: [tag, api]
    runs-on: \${{ inputs.client }}-prod
    env:
      TAG: \${{ needs.tag.outputs.tag }}
    steps:
      - name: Check out tag
        run: cd "$FRONT_DIR" && git fetch -q --tags origin && git checkout -q "$TAG"
      - name: Build and restart
        run: cd "$FRONT_DIR" && docker compose -f docker-compose.prod.yml up --build -d
`

export const PIPELINE_TEMPLATES: Record<PipelineTemplateId, string> = {
  example: PIPELINE_EXAMPLE,
  'branch-deploy': BRANCH_DEPLOY,
  'promote-tag': PROMOTE_TAG
}
