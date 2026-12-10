Feature: US-003 Manage teachers

  @US-003-S01
  Scenario: A teacher name must have 2 to 80 characters and be unique
    When I save a teacher named "A"
    Then I see "Name must have at least 2 characters"
    Given a teacher named "Ana López"
    When I save another teacher named "ana lópez"
    Then I see "A teacher with this name already exists"

  @US-003-S02
  Scenario: Email is optional but must be valid
    When I save a teacher with no email
    Then it is saved
    When I save a teacher with email "ana@"
    Then I see "Enter a valid email address"

  @US-003-S03
  Scenario: A teacher teaches at least one subject
    When I save a teacher with no subjects
    Then I see "Select at least one subject"

  @US-003-S04
  Scenario: Weekly periods are between 1 and the periods in the week
    Given a week of 5 days with 4 periods each
    When I save a teacher with 0 weekly periods
    Then I see "At least 1 hour"
    When I save a teacher with 21 weekly periods
    Then I see "The school week only has 20 periods"

  @US-003-S05
  Scenario: A part-time teacher works at least one day
    When I save a part-time teacher with no working days
    Then I see "Select at least one working day"

  @US-003-S06
  Scenario: A part-time teacher's window ends after it starts
    When I save a part-time teacher available from 10:00 to 09:00
    Then I see "End must be after start"

  @US-003-S07
  Scenario: A part-time teacher's window holds at least one full period
    Given periods of 60 minutes starting at 08:00
    When I save a part-time teacher available from 08:30 to 09:15
    Then I see "This window does not contain any full class period"

  @US-003-S08
  Scenario: A part-time teacher's window covers the contract
    Given periods of 60 minutes starting at 08:00
    When I save a part-time teacher with 10 periods, available Monday and Tuesday from 08:00 to 10:00
    Then I see "Availability only covers 4 periods/week (2/day × 2 days)"
