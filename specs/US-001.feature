Feature: US-001 Manage subjects

  @US-001-S01
  Scenario: A subject name must have 2 to 60 characters
    When I save a subject named "A"
    Then I see "Name must have at least 2 characters"
    When I save a subject with a 61-character name
    Then I see "Name must be 60 characters or fewer"

  @US-001-S02
  Scenario: Two subjects can't have the same name
    Given a subject named "Math"
    When I save another subject named "math"
    Then I see "A subject with this name already exists"

  @US-001-S03
  Scenario: Editing a subject keeps its own name and code
    Given a subject named "Math" with code "MAT"
    When I edit that subject and save it without changes
    Then it is saved

  @US-001-S04
  Scenario: A code has up to 6 letters and numbers
    When I save a subject with code "MATHEMA"
    Then I see "Code must be 6 characters or fewer"
    When I save a subject with code "M-1"
    Then I see "Use letters and numbers only"

  @US-001-S05
  Scenario: Two subjects can't share a code
    Given a subject with code "MAT"
    When I save another subject with code "mat"
    Then I see "Another subject uses this code"

  @US-001-S06
  Scenario: A subject needs a valid color
    When I save a subject with color "red"
    Then I see "Pick a valid color (#RRGGBB)"
