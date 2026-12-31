/** Windows/Linux: North draws the window buttons. */
describe('window controls', () => {
  beforeEach(() => {
    cy.visit('/connections?scenario=app', { onBeforeLoad: (win) => win.localStorage.clear() })
  })

  it('minimizes, swaps maximize for restore, and closes', () => {
    cy.get('[data-testid="window-minimize"]').click()
    cy.get('html').should('have.attr', 'data-window-action', 'minimize')
    cy.get('[data-testid="window-maximize"]').click()
    cy.get('[data-testid="window-restore"]').click()
    cy.get('[data-testid="window-maximize"]').should('be.visible')
    cy.get('[data-testid="window-close"]').click()
    cy.get('html').should('have.attr', 'data-window-action', 'close')
  })

  it('works over an open dialog without closing it', () => {
    cy.visit('/vpns?scenario=app')
    cy.get('[data-testid="vpn-new"]').click()
    cy.get('[role="dialog"]').should('be.visible')
    cy.get('[data-testid="window-minimize"]').click()
    cy.get('html').should('have.attr', 'data-window-action', 'minimize')
    cy.get('[role="dialog"]').should('be.visible')
  })
})
