# north-updater (ADR 0025): the only container with the Docker socket. It
# watches /updates for a request written by the API, then backs up the
# database, pulls the new API image, restarts it and rolls back on failure.
FROM docker:27-cli
RUN apk add --no-cache bash jq
COPY updater.sh /usr/local/bin/north-updater
RUN chmod +x /usr/local/bin/north-updater
CMD ["north-updater"]
