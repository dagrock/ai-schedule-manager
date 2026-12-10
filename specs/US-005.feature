Feature: US-005 Set up the school day

  @US-005-S01
  Scenario: At least one school day is selected
    When I save the school day with no days selected
    Then I see "Select at least one school day"

  @US-005-S02
  Scenario: Period count and lengths stay in range
    When I save 15 periods per day
    Then I see "At most 14"
    When I save periods of 10 minutes
    Then I see "At least 15 min"
    When I save 31 minutes between classes
    Then I see "At most 30 min"

  @US-005-S03
  Scenario: The school day can't run past midnight
    When I save a day starting at 20:00 with 6 periods of 60 minutes
    Then I see "The school day would run past midnight"

  @US-005-S04
  Scenario: A recess happens after a period and before the last one
    Given 6 periods per day
    When I save a recess after period 6
    Then I see "Must be before the last period (6)"
    When I save a recess with no label and 3 minutes long
    Then I see "Label is required" and "At least 5 min"
