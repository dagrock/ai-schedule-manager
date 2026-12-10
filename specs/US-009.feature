Feature: US-009 Know when a schedule is outdated

  @US-009-S01
  Scenario: A new schedule is up to date
    When I generate a schedule
    Then it is not marked outdated

  @US-009-S02
  Scenario: Changing my data marks it outdated
    Given a generated schedule
    When I delete a teacher
    Then the schedule is marked outdated because the data changed

  @US-009-S03
  Scenario: Changing the school day marks it outdated
    Given a generated schedule
    When I change the periods per day, or the recesses
    Then the schedule is marked outdated because the settings changed

  @US-009-S04
  Scenario: Moving a recess on the grid doesn't mark it outdated
    Given a generated schedule
    When I move a recess on its grid
    Then it is not marked outdated

  @US-009-S05
  Scenario: Older schedules compare the period settings
    Given a schedule saved before the settings check existed
    When I change the start time
    Then it is marked outdated
