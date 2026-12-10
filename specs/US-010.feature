Feature: US-010 Move lessons and see conflicts

  @US-010-S01
  Scenario: A dragged lesson snaps to the slot where it's dropped
    When I drag a lesson and drop it on Tuesday, period 3
    Then it moves to Tuesday, period 3

  @US-010-S02
  Scenario: A group with two lessons at once is marked
    When two lessons of the same group are in the same slot
    Then both are marked with a group overlap

  @US-010-S03
  Scenario: A teacher with two lessons at once is marked
    When two lessons of the same teacher are in the same slot
    Then both are marked with a teacher overlap

  @US-010-S04
  Scenario: A part-time teacher on a day they don't work is marked
    When a part-time teacher's lesson is on a day they don't work
    Then it is marked as teacher unavailable

  @US-010-S05
  Scenario: A part-time teacher outside their hours is marked
    When a part-time teacher's lesson is outside their time window on a working day
    Then it is marked as teacher unavailable

  @US-010-S06
  Scenario: A teacher who doesn't teach the subject is marked
    When a lesson's teacher doesn't teach its subject
    Then it is marked as teacher unqualified

  @US-010-S07
  Scenario: A lesson without a teacher is marked
    When a lesson has no teacher
    Then it is marked as missing a teacher

  @US-010-S08
  Scenario: A lesson whose teacher was deleted is marked
    When a lesson's teacher was deleted
    Then it is marked as missing a teacher

  @US-010-S09
  Scenario: A lesson can show several errors at once
    When a lesson overlaps and its teacher doesn't teach the subject
    Then it shows both errors

  @US-010-S10
  Scenario: A valid schedule shows no errors
    Given a schedule with no overlaps and qualified, available teachers
    Then no lesson is marked

  @US-010-S11
  Scenario: Lessons not on the grid are not marked
    Given lessons in the tray or outside the current grid
    Then they are not marked
