Feature: US-015 Keep my data between visits

  @US-015-S01
  Scenario: Data is saved automatically
    When I change any data and reload the page
    Then the change is still there

  @US-015-S02
  Scenario: Full storage is explained
    Given the browser storage is full
    When the app tries to save
    Then I see "Browser storage is full. Delete old schedule options."

  @US-015-S03
  Scenario: Export and import all data
    When I export my data and import that file
    Then everything is restored

  @US-015-S04
  Scenario: An invalid data file is rejected with the reason
    When I import a file that isn't school data, has another version, or lacks subjects, teachers or groups
    Then it is rejected with the reason
