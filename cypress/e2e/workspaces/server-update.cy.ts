/** ADR 0025: admins update the organization's North Server from Settings. */
describe('North Server update', () => {
  it('shows the available version and updates after confirming', () => {
    cy.visit('/w/acme/settings?scenario=app&workspaces=org')
    cy.get('[data-testid="server-update"]').should('contain', '0.1.65').and('contain', '0.1.66')
    cy.get('[data-testid="server-update"]')
      .contains('button', /Atualizar|Update|Actualizar/)
      .click()
    cy.get('[role="alertdialog"]')
      .contains('button', /Atualizar|Update|Actualizar/)
      .click()
    cy.get('[data-testid="server-update"]').should('contain', '0.1.66')
    cy.get('[data-testid="server-update"]')
      .contains('button', /Atualizar|Update/)
      .should('not.exist')
  })

  it('is hidden from members', () => {
    cy.visit('/w/acme/settings?scenario=app&workspaces=org&role=editor')
    cy.get('[data-testid="organization-access"]').should('be.visible')
    cy.get('[data-testid="server-update"]').should('not.exist')
  })
})
