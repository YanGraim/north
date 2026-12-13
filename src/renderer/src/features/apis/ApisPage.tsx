import { NameDialog } from '@renderer/components/NameDialog'
import { PageHeader } from '@renderer/components/PageHeader'
import { Button } from '@renderer/components/ui/button'
import { CollectionTransferDialog } from '@renderer/features/api/CollectionTransferDialog'
import { ApisTree } from '@renderer/features/navigation/ApisTree'
import { useCreateApiCollection } from '@renderer/hooks/use-api'
import { openApiStudioTab } from '@renderer/stores/sessions-store'
import { FolderInput, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

/** API collections, global or per client. Opening one starts the API studio in a tab. */
export function ApisPage(): React.JSX.Element {
  const { t } = useTranslation()
  const createCollection = useCreateApiCollection()
  const [naming, setNaming] = useState(false)
  const [transferOpen, setTransferOpen] = useState(false)
  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="apis-page">
      <PageHeader
        title={t('nav.apis')}
        subtitle={t('apisPage.subtitle')}
        actions={
          <>
            <Button type="button" variant="ghost" onClick={() => setTransferOpen(true)}>
              <FolderInput className="size-3.5" />
              {t('api.transfer.importExport')}
            </Button>
            <Button type="button" variant="outline" onClick={() => setNaming(true)}>
              <Plus className="size-3.5" />
              {t('api.studio.newCollection')}
            </Button>
          </>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
        <div className="max-w-2xl">
          <ApisTree
            collapsed={false}
            onCreate={() => setNaming(true)}
            onImport={() => setTransferOpen(true)}
          />
        </div>
      </div>
      <NameDialog
        open={naming}
        onOpenChange={setNaming}
        title={t('api.studio.newCollection')}
        showScope
        confirmLabel={t('common.create')}
        onSubmit={(input) => {
          createCollection.mutate(
            { clientId: input.clientId, name: input.name },
            {
              onSuccess: (collection) =>
                openApiStudioTab({
                  collectionId: collection.id,
                  collectionName: collection.name,
                  clientId: collection.clientId,
                  title: collection.name
                })
            }
          )
        }}
      />
      <CollectionTransferDialog open={transferOpen} onOpenChange={setTransferOpen} />
    </div>
  )
}
