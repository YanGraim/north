function visit(): void {
  cy.visit('/pipelines?scenario=app', { onBeforeLoad: (win) => win.localStorage.clear() })
  cy.get('[data-testid="pipelines-page"]').should('be.visible')
}

describe('Pipelines (REC-029)', () => {
  it('runs a pipeline and shows each step with its log', () => {
    visit()
    cy.get('[data-testid="pipeline-list"]').should('contain', 'Deploy WMS')
    cy.get('[data-testid="pipeline-run"]').click()
    cy.get('[data-testid="pipeline-run-view"]').should('contain', 'Sucesso')
    cy.get('[data-testid="pipeline-run-view"]').should('contain', 'Build')
    cy.get('[data-testid="pipeline-run-view"]').should('contain', 'Servidor web')
    cy.contains('[data-testid="pipeline-run-view"] button', 'Atualizar código').click()
    cy.get('[data-testid="pipeline-run-view"] pre').should('contain', 'ok')
    cy.get('[data-testid="pipeline-runs"] li').should('have.length', 1)
  })

  it('validates the YAML and blocks saving with errors', () => {
    visit()
    cy.contains('[role="tab"]', 'Editar').click()
    cy.contains('YAML válido').should('be.visible')
    cy.get('[data-testid="pipeline-yaml-editor"] .cm-content').first().click({ force: true })
    cy.focused().type('{ctrl+home}{cmd+upArrow}x', { force: true })
    cy.get('[data-testid="pipeline-issues"]').should('be.visible')
    cy.get('[data-testid="pipeline-save"]').should('be.disabled')
  })

  it('shows the secrets the YAML references', () => {
    visit()
    cy.contains('[role="tab"]', 'Secrets').click()
    cy.get('[data-testid="pipeline-secrets"]').should('contain', 'DEPLOY_TOKEN')
    cy.get('[data-testid="pipeline-secrets"]').should('contain', 'Salvo no cofre')
  })

  it('creates a pipeline from the production template', () => {
    visit()
    cy.get('[data-testid="pipeline-new"]').click()
    cy.get('[data-testid="pipeline-template-promote-tag"]').click()
    cy.get('[data-testid="pipeline-yaml-editor"]').should('contain', 'Deploy production')
    cy.contains('YAML válido').should('be.visible')
    cy.get('[data-testid="pipeline-save"]').click()
    cy.get('[data-testid="pipeline-list"]').should('contain', 'Deploy production')
  })
})
