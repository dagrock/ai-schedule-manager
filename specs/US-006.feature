Feature: US-006 Generate a schedule without overlaps

  Background:
    Given the demo school

  @US-006-S01
  Scenario: Every lesson is placed on the grid
    When I generate a schedule
    Then no lesson is left unplaced

  @US-006-S02
  Scenario: Every curriculum period becomes exactly one lesson
    When I generate a schedule
    Then each group has exactly as many lessons of each subject as its curriculum says

  @US-006-S03
  Scenario: A group is never in two places at the same time
    When I generate a schedule
    Then no group has two lessons on the same day and period

  @US-006-S04
  Scenario: A teacher is never in two places at the same time
    When I generate a schedule
    Then no teacher has two lessons on the same day and period

  @US-006-S05
  Scenario: Part-time teachers only teach inside their availability
    When I generate a schedule
    Then every lesson of a part-time teacher is on one of their days and inside their time window

  @US-006-S06
  Scenario: A fixed teacher teaches their lessons
    When I generate a schedule
    Then every curriculum item with a fixed teacher has that teacher on all its lessons

  @US-006-S07
  Scenario: The same option number gives the same schedule
    When I generate twice with the same option number
    Then both schedules are identical

  @US-006-S08
  Scenario: Different option numbers give different schedules
    When I generate with option numbers 1 and 2
    Then the lessons are in different slots
