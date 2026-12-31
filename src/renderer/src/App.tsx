import { WindowControls } from '@renderer/components/layout/WindowControls'
import { AgentsBoard } from '@renderer/features/agents/AgentsBoard'
import { ApisPage } from '@renderer/features/apis/ApisPage'
import { ClientPage } from '@renderer/features/connections/ClientPage'
import { ConnectionListPage } from '@renderer/features/connections/ConnectionListPage'
import { ContainersPage } from '@renderer/features/containers/ContainersPage'
import { DashboardPage } from '@renderer/features/dashboard/DashboardPage'
import { ManualPage } from '@renderer/features/help/ManualPage'
import { HistoryPage } from '@renderer/features/history/HistoryPage'
import { LogFollowWindowPage } from '@renderer/features/log-follow/LogFollowWindowPage'
import { PipelinesPage } from '@renderer/features/pipelines/PipelinesPage'
import { SettingsPage } from '@renderer/features/settings/SettingsPage'
import { VpnsPage } from '@renderer/features/vpns/VpnsPage'
import {
  LegacyRouteRedirect,
  ScopedRedirect,
  WorkspaceScope
} from '@renderer/features/workspaces/WorkspaceScope'
import { Route, Routes } from 'react-router-dom'

function App(): React.JSX.Element {
  return (
    <>
      <Routes>
        <Route path="log-follow/:followId" element={<LogFollowWindowPage />} />
        <Route path="w/:workspaceId" element={<WorkspaceScope />}>
          <Route index element={<ScopedRedirect to="/dashboard" />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="connections" element={<ConnectionListPage mode="all" />} />
          <Route path="favorites" element={<ConnectionListPage mode="favorites" />} />
          <Route path="recents" element={<ConnectionListPage mode="recents" />} />
          <Route path="clients/:clientId" element={<ClientPage />} />
          <Route path="tags/:tagId" element={<ConnectionListPage mode="tag" />} />
          <Route path="apis" element={<ApisPage />} />
          <Route path="history" element={<HistoryPage />} />
          <Route path="vpns" element={<VpnsPage />} />
          <Route path="containers" element={<ContainersPage />} />
          <Route path="pipelines" element={<PipelinesPage />} />
          <Route path="agents" element={<AgentsBoard />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="settings/manual" element={<ManualPage />} />
          <Route path="help" element={<ScopedRedirect to="/settings/manual" />} />
          <Route path="*" element={<ScopedRedirect to="/dashboard" />} />
        </Route>
        <Route path="*" element={<LegacyRouteRedirect />} />
      </Routes>
      <WindowControls />
    </>
  )
}

export default App
