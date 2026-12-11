type ContainersMock = {
  setEngine: (status: unknown) => void
  failNext: (code: string) => void
  calls: { action: string; id: string }[]
  emitLog: (lines: string[]) => void
  endLog: (code: string | null) => void
  openLogs: () => number
}

function visit(): void {
  cy.visit('/containers?scenario=app', { onBeforeLoad: (win) => win.localStorage.clear() })
  cy.get('[data-testid="containers-page"]').should('be.visible')
}

function mock(): Cypress.Chainable<ContainersMock> {
  return cy
    .window()
    .then((win) => (win as unknown as { __containersMock: ContainersMock }).__containersMock)
}

function invalidate(): void {
  cy.window().then((win) => (win as unknown as { __e2eInvalidate: () => void }).__e2eInvalidate())
}

function openMenu(name: string): void {
  cy.get(`[data-testid="container-row"][data-name="${name}"]`)
    .first()
    .find('[data-testid="container-actions"]')
    .click()
}

describe('Containers', () => {
  it('lists containers grouped by compose project with the engine summary', () => {
    visit()
    cy.get('[data-testid="containers-engine"]').should('contain.text', 'Colima 27.3.1')
    cy.get('[data-testid="container-group"][data-project="shop"]')
      .find('[data-testid="container-row"]')
      .should('have.length', 2)
    cy.get('[data-testid="container-group"][data-project=""]').should('contain.text', 'scratch')
    cy.get('[data-testid="container-row"][data-name="shop-web-1"]')
      .find('[data-testid="container-cpu"]')
      .should('contain.text', '1.5%')
    cy.get('[data-testid="container-row"][data-name="shop-db-1"]')
      .find('[data-testid="container-memory"]')
      .should('contain.text', '512 MiB')
  })

  it('shows install guidance when no engine exists', () => {
    visit()
    mock().then((m) => m.setEngine({ ok: false, code: 'ENGINE_NOT_FOUND', os: 'darwin' }))
    invalidate()
    cy.get('[data-testid="containers-engine-problem"]')
      .should('have.attr', 'data-code', 'ENGINE_NOT_FOUND')
      .and('contain.text', 'brew install colima docker')
    mock().then((m) =>
      m.setEngine({ ok: true, engine: { kind: 'docker', version: '27.0.0', os: 'linux' } })
    )
    cy.get('[data-testid="containers-recheck"]').click()
    cy.get('[data-testid="container-group"]').should('exist')
  })

  it('shows a dedicated notice for permission problems', () => {
    visit()
    mock().then((m) => m.setEngine({ ok: false, code: 'PERMISSION_DENIED', os: 'linux' }))
    invalidate()
    cy.get('[data-testid="containers-engine-problem"]').should('contain.text', 'usermod -aG docker')
  })

  it('stops a running container', () => {
    visit()
    openMenu('shop-web-1')
    cy.contains('[role="menuitem"]', 'Parar').click()
    cy.get('[data-testid="container-row"][data-name="shop-web-1"]').should(
      'have.attr',
      'data-state',
      'exited'
    )
    mock().its('calls').should('deep.include', { id: 'shop-web-1-id', action: 'stop' })
  })

  it('translates a container removed mid-action', () => {
    visit()
    mock().then((m) => m.failNext('CONTAINER_NOT_FOUND'))
    openMenu('shop-web-1')
    cy.contains('[role="menuitem"]', 'Reiniciar').click()
    cy.contains('Container não encontrado').should('be.visible')
  })

  it('removes a stopped container after confirming', () => {
    visit()
    openMenu('scratch')
    cy.contains('[role="menuitem"]', 'Remover').click()
    cy.get('[data-testid="container-confirm-ok"]').click()
    cy.get('[data-testid="container-row"][data-name="scratch"]').should('not.exist')
  })

  it('cleans up containers stopped for more than 7 days', () => {
    visit()
    cy.get('[data-testid="container-stale"]').should('contain.text', 'old-redis')
    cy.get('[data-testid="container-stale-remove"]').click()
    cy.get('[data-testid="container-confirm-ok"]').click()
    cy.get('[data-testid="container-stale"]').should('not.exist')
    cy.get('[data-testid="container-row"][data-name="old-redis"]').should('not.exist')
  })

  it('streams logs and closes the stream with the panel', () => {
    visit()
    openMenu('shop-web-1')
    cy.contains('[role="menuitem"]', 'Logs').click()
    cy.get('[data-testid="container-logs-body"]').should('contain.text', 'ready on :80')
    mock().then((m) => m.emitLog(['GET / 200']))
    cy.get('[data-testid="container-logs-body"]').should('contain.text', 'GET / 200')
    mock().then((m) => m.endLog('CONTAINER_NOT_FOUND'))
    cy.get('[data-testid="container-logs-ended"]').should(
      'contain.text',
      'Container não encontrado'
    )
    cy.get('[data-testid="container-logs-close"]').click()
    cy.get('[data-testid="container-logs"]').should('not.exist')
    mock().then((m) => expect(m.openLogs()).to.eq(0))
  })

  it('sets a memory limit', () => {
    visit()
    openMenu('shop-web-1')
    cy.contains('[role="menuitem"]', 'Limite de memória').click()
    cy.get('[data-testid="container-limit-input"]').clear().type('2')
    cy.get('[data-testid="container-limit-save"]').should('be.disabled')
    cy.get('[data-testid="container-limit-input"]').clear().type('256')
    cy.get('[data-testid="container-limit-save"]').click()
    cy.get('[data-testid="container-row"][data-name="shop-web-1"]')
      .find('[data-testid="container-memory"]')
      .should('contain.text', '256 MiB')
  })

  for (const width of [960, 1280]) {
    it(`keeps rows on one line and inside the card at ${width}px, with and without logs`, () => {
      const checkRows = (): void => {
        cy.get('[data-testid="container-row"]').each(($row) => {
          const row = $row[0]
          const memory = row.querySelector('[data-testid="container-memory"]') as HTMLElement
          const actions = row.querySelector('[data-testid="container-actions"]') as HTMLElement
          expect(memory.getBoundingClientRect().height, 'memory is one line').to.be.lessThan(24)
          expect(memory.scrollWidth, 'memory not clipped').to.be.at.most(memory.clientWidth)
          expect(row.scrollWidth, 'row does not overflow').to.be.at.most(row.clientWidth)
          expect(actions.getBoundingClientRect().right).to.be.at.most(
            row.getBoundingClientRect().right
          )
        })
      }
      cy.viewport(width, 800)
      visit()
      cy.get('[data-testid="container-row"][data-name="shop-web-1"]')
        .find('[data-testid="container-memory"]')
        .should('have.text', '64.0 MiB')
      checkRows()
      openMenu('shop-web-1')
      cy.contains('[role="menuitem"]', 'Logs').click()
      cy.get('[data-testid="container-logs"]').should('be.visible')
      checkRows()
    })
  }
})
