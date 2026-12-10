Feature: US-012 Create and move recesses on the schedule

  @US-012-S01
  Scenario: Recesses are managed in the school day settings
    When I add, edit or delete a recess in Settings
    Then the school day shows the change

  @US-012-S02
  Scenario: Moving a recess on the grid updates the times
    Given a recess after period 3
    When I move it to after period 2 on the grid
    Then periods 3 and later start later by the recess length
