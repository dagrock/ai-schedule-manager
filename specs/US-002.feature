Feature: US-002 Import subjects from a CSV file

  @US-002-S01
  Scenario: A row with only a name is valid
    When I import a row with name "Biology" and no code or color
    Then the row is accepted

  @US-002-S02
  Scenario: Invalid rows are rejected with the reason
    When I import a row with name "B"
    Then it is rejected with "name too short"
    When I import a row with code "B-1"
    Then it is rejected with "code must be alphanumeric"
    When I import a row with color "blue"
    Then it is rejected with "invalid color"

  @US-002-S03
  Scenario: I see a preview before the subjects are added
    When I choose a CSV file
    Then I see its rows, valid and rejected, before anything is added
