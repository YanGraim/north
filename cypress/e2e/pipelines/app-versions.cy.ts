/** REC-029: the client page shows which tag each server runs. */
const CLIENT_ID = 'b1000000-0000-4000-8000-000000000001'
const SSH_CONNECTION_ID = 'b5000000-0000-4000-8000-000000000005'

describe('versions on servers', () => {
  it('watches a git folder and shows the tag read over SSH', () => {
    cy.visit(`/clients/${CLIENT_ID}?scenario=app`)
    cy.get('[data-testid="client-versions"]').should('be.visible')
    cy.get('[data-testid="client-versions-add"]').click()
    cy.get('[data-testid="app-version-label"]').type('API')
    cy.get('[data-testid="app-version-path"]').type('/var/www/html/wms-api')
    cy.get('[data-testid="client-versions"]')
      .contains('button', /Acompanhar|Watch|Seguir/)
      .click()
    cy.get('[data-testid="app-version-ref"]').should('have.text', 'release-4-12-007')
    cy.get('[data-testid="client-versions"]').should('contain', 'e2e-user')
    cy.get(`[data-testid="client-versions-refresh-${SSH_CONNECTION_ID}"]`).should('exist')
  })
})
