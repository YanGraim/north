/** REC-033: the URL and the Params table are two views of the same query. */
const URL_FIELD = '[data-testid="api-url"] .cm-content'

function openSavedRequest(): void {
  cy.visit('/apis?scenario=app', { onBeforeLoad: (win) => win.localStorage.clear() })
  cy.contains('[data-testid="api-collection-card"]', 'WMS').click()
  cy.contains('Listar pedidos').click()
}

function row(index: number): Cypress.Chainable<JQuery<HTMLElement>> {
  return cy.get('[data-testid="api-params"] [data-testid="kv-row"]').eq(index)
}

function expectRow(index: number, key: string, value: string, enabled: boolean): void {
  row(index).find('input').should('have.value', key)
  row(index).find('.cm-content').should('have.text', value)
  row(index).find('[role="checkbox"]').should('have.attr', 'aria-checked', String(enabled))
}

describe('API query params', () => {
  beforeEach(openSavedRequest)

  it('shows params saved in the old format in the URL', () => {
    cy.get(URL_FIELD).should('have.text', 'https://wms.test/pedidos?status=aberto')
    expectRow(0, 'status', 'aberto', true)
    expectRow(1, 'debug', '1', false)
  })

  it('updates the URL when the table changes', () => {
    row(0).find('.cm-content').type('{selectall}fechado')
    cy.get(URL_FIELD).should('have.text', 'https://wms.test/pedidos?status=fechado')
    row(1).find('[role="checkbox"]').click()
    cy.get(URL_FIELD).should('have.text', 'https://wms.test/pedidos?status=fechado&debug=1')
    row(2).find('input').type('page')
    row(2).find('.cm-content').type('2')
    cy.get(URL_FIELD).should('have.text', 'https://wms.test/pedidos?status=fechado&debug=1&page=2')
    row(0).find('[role="checkbox"]').click()
    cy.get(URL_FIELD).should('have.text', 'https://wms.test/pedidos?debug=1&page=2')
    expectRow(0, 'status', 'fechado', false)
  })

  it('updates the table while typing in the URL and saves without duplicating', () => {
    cy.get(URL_FIELD).type('{end}&page=2&q=a%20b&')
    cy.get(URL_FIELD).should('have.text', 'https://wms.test/pedidos?status=aberto&page=2&q=a%20b&')
    expectRow(0, 'status', 'aberto', true)
    expectRow(1, 'debug', '1', false)
    expectRow(2, 'page', '2', true)
    expectRow(3, 'q', 'a b', true)
    cy.get(URL_FIELD).type(Cypress.platform === 'darwin' ? '{cmd}s' : '{ctrl}s')
    cy.window()
      .its('__e2eApiRequestUpdates')
      .should('have.length', 1)
      .its(0)
      .should((input: unknown) => {
        const saved = input as { url: string; definition: { queryParams: unknown[] } }
        expect(saved.url).to.eq('https://wms.test/pedidos?status=aberto&page=2&q=a%20b&')
        expect(saved.definition.queryParams).to.deep.eq([
          { key: 'debug', value: '1', enabled: false }
        ])
      })
  })
})
