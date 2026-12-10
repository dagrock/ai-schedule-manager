Feature: US-013 Keep several schedule options

  @US-013-S01
  Scenario: Manage schedule options
    When I generate a new option, rename it, choose it, or delete it
    Then the list of options shows the change and the active one is shown on the grid

  @US-013-S02
  Scenario: Regenerate an option from scratch
    Given an option I edited by hand
    When I regenerate it
    Then it is generated again from the current data
