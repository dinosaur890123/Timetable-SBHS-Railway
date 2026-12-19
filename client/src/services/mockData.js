export const mockDayTimetable = {
  "date": new Date().toISOString().split('T')[0],
  "dayNumber": 1,
  "dayName": "MonA",
  "bellPlanName": "MonA",
  "periods": [
    { "bell": "1", "time": "09:00", "endTime": "10:00", "type": "T", "status": "NORMAL", "bellDisplay": "Period 1", "isBreak": false, "isRealBreak": false, "isRollCall": false, "isSportOrScripture": false, "title": "12MAT 1", "shortName": "12MAT 1", "fullTitle": "12 Mathematics Ext 1", "year": 12, "faculty": "Mathematics", "colour": "#3b82f6", "room": "201", "fullTeacher": "Adam Brown", "teacherCode": "AB", "isSubstituted": false, "isCancelled": false, "hasRoomChange": false },
    { "bell": "2", "time": "10:05", "endTime": "11:05", "type": "T", "status": "NORMAL", "bellDisplay": "Period 2", "isBreak": false, "isRealBreak": false, "isRollCall": false, "isSportOrScripture": false, "title": "12PHY 1", "shortName": "12PHY 1", "fullTitle": "12 Physics 1", "year": 12, "faculty": "Science", "colour": "#ef4444", "room": "501", "fullTeacher": "Claire Davis", "teacherCode": "CD", "isSubstituted": false, "isCancelled": false, "hasRoomChange": true },
    { "bell": "R", "time": "11:05", "endTime": "11:25", "type": "R", "status": "NORMAL", "bellDisplay": "Recess", "isBreak": true, "isRealBreak": true, "isRollCall": false, "isSportOrScripture": false, "title": "Recess", "shortName": "Recess", "fullTitle": "Recess", "year": null, "faculty": "", "colour": null, "room": "", "fullTeacher": "", "teacherCode": "", "isSubstituted": false, "isCancelled": false, "hasRoomChange": false },
    { "bell": "3", "time": "11:25", "endTime": "12:25", "type": "T", "status": "NORMAL", "bellDisplay": "Period 3", "isBreak": false, "isRealBreak": false, "isRollCall": false, "isSportOrScripture": false, "title": "12ENG 1", "shortName": "12ENG 1", "fullTitle": "12 English Advanced 1", "year": 12, "faculty": "English", "colour": "#22c55e", "room": "305", "fullTeacher": "Mary Ann Cradock", "teacherCode": "CRAM", "isSubstituted": true, "isCancelled": false, "hasRoomChange": false },
    { "bell": "4", "time": "12:30", "endTime": "13:30", "type": "T", "status": "NORMAL", "bellDisplay": "Period 4", "isBreak": false, "isRealBreak": false, "isRollCall": false, "isSportOrScripture": false, "title": "Free Period", "shortName": "Free Period", "fullTitle": "Free Period", "year": null, "faculty": "", "colour": null, "room": "", "fullTeacher": "", "teacherCode": "", "isSubstituted": false, "isCancelled": false, "hasRoomChange": false },
    { "bell": "MTL1", "time": "13:30", "endTime": "13:50", "type": "R", "status": "NORMAL", "bellDisplay": "Lunch 1", "isBreak": true, "isRealBreak": true, "isRollCall": false, "isSportOrScripture": false, "title": "Lunch 1", "shortName": "Lunch 1", "fullTitle": "Lunch 1", "year": null, "faculty": "", "colour": null, "room": "", "fullTeacher": "", "teacherCode": "", "isSubstituted": false, "isCancelled": false, "hasRoomChange": false },
    { "bell": "MTL2", "time": "13:50", "endTime": "14:07", "type": "R", "status": "NORMAL", "bellDisplay": "Lunch 2", "isBreak": true, "isRealBreak": true, "isRollCall": false, "isSportOrScripture": false, "title": "Lunch 2", "shortName": "Lunch 2", "fullTitle": "Lunch 2", "year": null, "faculty": "", "colour": null, "room": "", "fullTeacher": "", "teacherCode": "", "isSubstituted": false, "isCancelled": false, "hasRoomChange": false },
    { "bell": "5", "time": "14:15", "endTime": "15:15", "type": "T", "status": "NORMAL", "bellDisplay": "Period 5", "isBreak": false, "isRealBreak": false, "isRollCall": false, "isSportOrScripture": false, "title": "12ECO 1", "shortName": "12ECO 1", "fullTitle": "12 Economics 1", "year": 12, "faculty": "SocialScience", "colour": "#eab308", "room": "402", "fullTeacher": "Grace Harris", "teacherCode": "GH", "isSubstituted": false, "isCancelled": false, "hasRoomChange": false }
  ],
  "subjects": {
    "12MAT 1": { "title": "12 Mathematics Ext 1", "shortTitle": "12MAT 1", "year": 12, "colour": "#3b82f6", "faculty": "Mathematics" },
    "12PHY 1": { "title": "12 Physics 1", "shortTitle": "12PHY 1", "year": 12, "colour": "#ef4444", "faculty": "Science" },
    "12ENG 1": { "title": "12 English Advanced 1", "shortTitle": "12ENG 1", "year": 12, "colour": "#22c55e", "faculty": "English" },
    "12ECO 1": { "title": "12 Economics 1", "shortTitle": "12ECO 1", "year": 12, "colour": "#eab308", "faculty": "SocialScience" }
  }
};

export const mockDailyNews = {
  "date": "2023-11-20",
  "notices": [
    {
      "title": "Debating Meeting",
      "content": "All senior debaters please meet in Room 101 at Lunch.",
      "years": ["11", "12"],
      "displayYears": "Years 11, 12",
      "authorName": "Ms K Smith",
      "isMeeting": 1,
      "meetingTime": "Lunch",
      "relativeWeight": 2
    },
    {
      "title": "Basketball Trials",
      "content": "Opens Basketball trials are on Thursday after school in the Gym.",
      "years": ["All"],
      "displayYears": "All Students",
      "authorName": "Mr J Doe",
      "isMeeting": 0,
      "relativeWeight": 1
    },
     {
      "title": "Library Closed",
      "content": "The library will be closed period 4 for a seminar.",
      "years": ["All"],
      "displayYears": "All Students",
      "authorName": "Librarian",
      "isMeeting": 0,
      "relativeWeight": 0
    }
  ]
};

export const mockUserInfo = {
  "givenName": "John",
  "surname": "Citizen",
  "studentId": "430000000",
  "yearGroup": "12",
  "rollClass": "12Mt"
};
