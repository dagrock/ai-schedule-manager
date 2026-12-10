Feature: US-004 Manage grades and groups

  @US-004-S01
  Scenario: The same grade and group name can't be used twice
    Given group "1st A"
    When I save another group with grade "1st" and name "a"
    Then I see 'Group "1st a" already exists'

  @US-004-S02
  Scenario: A curriculum has at least one subject, each listed once
    When I save a group with no subjects
    Then I see "Add at least one subject"
    When I save a group with Math listed twice
    Then I see "Subject listed twice"

  @US-004-S03
  Scenario: A group's periods fit in the week
    Given a week of 20 periods
    When I save a group with Math 12 periods and Art 10 periods
    Then I see "Total is 22 h/week but the week only has 20 periods"

  @US-004-S04
  Scenario: A fixed teacher must teach the subject
    Given "Ana" teaches only Math
    When I fix Ana as the Art teacher of a group
    Then I see "Ana doesn't teach this subject"
