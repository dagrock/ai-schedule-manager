Feature: US-007 Respect teacher hours

  @US-007-S01
  Scenario: No teacher goes over their weekly periods
    Given the demo school
    When I generate a schedule
    Then no teacher has more lessons than their weekly periods

  @US-007-S02
  Scenario: Missing periods stay without a teacher and are reported
    Given a subject needs more periods than its teachers have left
    When teachers are assigned
    Then no teacher goes over their weekly periods
    And the missing periods are reported

  @US-007-S03
  Scenario: Losing a teacher doesn't overload the others
    Given the demo school without Ana
    When I generate a schedule
    Then Carlos gets at most his 25 periods and the rest stays without a teacher, with a warning

  @US-007-S04
  Scenario: Part-time teachers get exactly their contract
    Given the demo school
    When I generate a schedule
    Then every part-time teacher has exactly their contracted periods

  @US-007-S05
  Scenario: A part-time teacher is topped up by splitting a full-time teacher's subject
    Given a part-time teacher still short of their contract
    And a full-time teacher with a subject they both teach
    When teachers are assigned
    Then part of that subject goes to the part-time teacher until the contract is met

  @US-007-S06
  Scenario: I'm warned when a part-time contract can't be met
    Given a part-time teacher whose subjects don't have enough periods in the curriculum
    When teachers are assigned
    Then I get a warning about that teacher

  @US-007-S07
  Scenario: A subject in a group goes to one teacher when someone has room
    Given a teacher with enough free periods for the whole subject
    When teachers are assigned
    Then that teacher gets all its periods

  @US-007-S08
  Scenario: A subject is split between as few teachers as possible
    Given no single teacher has room for the whole subject
    When teachers are assigned
    Then it is split between the fewest teachers that can cover it

  @US-007-S09
  Scenario: A fixed teacher keeps only the periods they have room for
    Given a fixed teacher with fewer free periods than the subject needs
    When teachers are assigned
    Then they keep the periods up to their limit and the rest stays without a teacher

  @US-007-S10
  Scenario: Availability limits a teacher as much as their weekly periods
    Given a part-time teacher whose availability is smaller than their weekly periods
    When teachers are assigned
    Then they get no more periods than their availability allows
