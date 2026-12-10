Feature: US-011 Fix a schedule with grid tools

  @US-011-S01
  Scenario: Free slots skip times when the group or teacher is busy
    When I look for a free slot for a lesson
    Then no suggestion is a slot where its group or teacher already has a lesson

  @US-011-S02
  Scenario: Free slots respect a part-time teacher's availability
    When I look for a free slot for a part-time teacher's lesson
    Then every suggestion is inside their availability

  @US-011-S03
  Scenario: The lesson's own slot is never suggested
    When I look for a free slot for a lesson
    Then its current slot is not suggested

  @US-011-S04
  Scenario: Compact days and spread subjects come first
    When I look for a free slot for a lesson
    Then slots next to the group's other lessons, on days without that subject, are listed first

  @US-011-S05
  Scenario: A full week has no free slots
    Given the group has no free slot left
    When I look for a free slot
    Then there are no suggestions

  @US-011-S06
  Scenario: Swapping exchanges the slots and nothing else
    When I swap two lessons
    Then each takes the other's day and period, and their subject, group and teacher stay the same

  @US-011-S07
  Scenario: A lesson can be swapped with an unplaced one
    When I swap a placed lesson with one in the tray
    Then the tray lesson takes the slot and the other goes to the tray

  @US-011-S08
  Scenario: Unplaced lessons are placed without conflicts
    Given lessons in the tray with free slots available
    When I place unplaced lessons
    Then all of them are placed and there are no conflicts

  @US-011-S09
  Scenario: One lesson can be moved to make room
    Given a tray lesson whose only possible slots are taken
    When I place unplaced lessons
    Then one blocking lesson moves and the tray lesson is placed

  @US-011-S10
  Scenario: Lessons that don't fit stay in the tray
    Given a tray lesson with no possible slot
    When I place unplaced lessons
    Then it stays in the tray

  @US-011-S11
  Scenario: Lessons removed from a generated schedule can be put back
    Given a generated demo schedule with some lessons moved to the tray
    When I place unplaced lessons
    Then they are all placed again
