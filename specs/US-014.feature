Feature: US-014 Export a schedule

  @US-014-S01
  Scenario: Export one timetable or all of them
    When I export by group or by teacher, for one or for all
    Then the file contains exactly those timetables

  @US-014-S02
  Scenario: Exported grids show times, recesses and lessons
    When I export a grid as PDF or CSV
    Then each row shows the period and its time, recesses appear as rows, and each lesson shows its subject and teacher or group

  @US-014-S03
  Scenario: The CSV list has one row per lesson
    When I export the CSV list
    Then it has one row per placed lesson
