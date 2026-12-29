/** REC-034: the user picks which sections show on the navigation rail. */
describe('navigation rail items', () => {
  it('hides a section from Settings and keeps it hidden after a reload', () => {
    cy.visit('/settings?scenario=app', { onBeforeLoad: (win) => win.localStorage.clear() })
    cy.get('[data-testid="rail-agents"]').should('be.visible')
    cy.get('[data-testid="settings-nav-agents"]').scrollIntoView().click()
    cy.get('[data-testid="rail-agents"]').should('not.exist')
    cy.reload()
    cy.get('[data-testid="rail-settings"]').should('be.visible')
    cy.get('[data-testid="rail-connections"]').should('be.visible')
    cy.get('[data-testid="rail-agents"]').should('not.exist')
    cy.get('[data-testid="settings-nav-agents"]').scrollIntoView().click()
    cy.get('[data-testid="rail-agents"]').should('be.visible')
  })

  it('has a button for the West IDE right above the history', () => {
    cy.visit('/connections?scenario=app', { onBeforeLoad: (win) => win.localStorage.clear() })
    cy.get('[data-testid="rail-west"]').next().should('have.attr', 'data-testid', 'rail-history')
    cy.get('[data-testid="rail-west"]').click()
    cy.get('html').should('have.attr', 'data-west-opened', 'true')
    cy.location('pathname').should('include', '/connections')
  })

  it('toggles sections from the rail context menu', () => {
    cy.visit('/connections?scenario=app', { onBeforeLoad: (win) => win.localStorage.clear() })
    cy.get('[data-testid="rail-history"]').rightclick()
    cy.get('[data-testid="rail-toggle-history"]').click()
    cy.get('[data-testid="rail-history"]').should('not.exist')
    cy.get('[data-testid="rail-toggle-history"]').click()
    cy.get('[data-testid="rail-history"]').should('exist')
  })
})
