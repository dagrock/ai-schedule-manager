Feature: US-008 Check readiness before generating

  @US-008-S01
  Scenario: The demo school has no issues
    Given the demo school
    Then the readiness check lists no issues

  @US-008-S02
  Scenario: Removing a needed teacher is an error
    Given the demo school without one teacher
    Then the readiness check shows an error that the others can't cover the periods

  @US-008-S03
  Scenario: A week with no periods is an error
    Given no school days
    Then the readiness check shows an error

  @US-008-S04
  Scenario: A subject nobody teaches is an error
    Given a group takes Art and no teacher teaches Art
    Then the readiness check shows an error for Art

  @US-008-S05
  Scenario: A subject whose teachers don't have enough periods is an error
    Given groups need more Math periods than the Math teachers have
    Then the readiness check shows an error for Math

  @US-008-S06
  Scenario: A teacher's capacity counts their availability
    Given a teacher with 20 weekly periods but available for only 4
    Then the readiness check counts 4 periods for them

  @US-008-S07
  Scenario: A teacher of two subjects is not counted twice
    Given one teacher is the only one for Math and Art
    And the groups need more Math and Art together than that teacher has
    Then the readiness check shows an error

  @US-008-S08
  Scenario: A group that needs more periods than the week has is an error
    Given a group whose curriculum needs more periods than the week has
    Then the readiness check shows an error for that group

  @US-008-S09
  Scenario: A fixed teacher over their limit is an error
    Given a teacher fixed for more periods than their weekly limit
    Then the readiness check shows an error for that teacher

  @US-008-S10
  Scenario: Fixed periods are subtracted before checking the open ones
    Given a teacher already fixed for some periods
    Then only their remaining periods count for subjects without a fixed teacher

  @US-008-S11
  Scenario: Invalid data is a warning
    Given a curriculum item with a deleted subject or teacher
    Then the readiness check shows a warning

  @US-008-S12
  Scenario: A part-time availability shorter than the contract is a warning
    Given a part-time teacher available for fewer periods than their contract
    Then the readiness check shows a warning

  @US-008-S13
  Scenario: A part-time availability with no full period is a warning
    Given a part-time teacher whose window holds no full period
    Then the readiness check shows a warning

  @US-008-S14
  Scenario: A curriculum too small for a part-time contract is a warning
    Given a part-time teacher whose subjects have fewer periods in all curriculums than their contract
    Then the readiness check shows a warning

  @US-008-S15
  Scenario: Errors come before warnings
    Given data with both errors and warnings
    Then the readiness check lists all errors first

  @US-008-S16
  Scenario: Each issue links to where I can fix it
    Given an issue about a teacher
    Then it links to that teacher's edit form
    Given an issue about the school day
    Then it links to the settings page
