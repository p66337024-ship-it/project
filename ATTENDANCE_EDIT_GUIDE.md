# Admin Attendance Edit Feature Guide

## Overview
Admins can now manually edit student attendance records in case students don't bring their mobile devices to mark attendance. This allows for flexible attendance management.

## Features Added

### 1. Edit Attendance Button
- Each attendance record in the Attendance Management table now has an **Edit** button
- Admins can click this button to modify a student's attendance status

### 2. Edit Attendance Modal
A new modal dialog has been added that allows admins to:
- View student name and roll number (read-only)
- Change attendance status (Present/Absent)
- Set the time for present attendance
- Save changes back to Firebase

### 3. Student Name in Excel Export
The exported attendance Excel/CSV file includes:
- **Student Name** ✓
- Roll No
- Department
- Year
- Time
- Date

## How to Use

### Step 1: Navigate to Attendance Management
1. Login as Admin
2. Click on the **Attendance Management** tab
3. Select a date from the date picker

### Step 2: Edit a Student's Attendance
1. Locate the student in the attendance table
2. Click the **Edit** button in the Actions column
3. The "Edit Attendance" modal will appear

### Step 3: Modify Attendance
In the modal:
1. **Status**: Select either:
   - **Present** - Mark the student as present
   - **Absent** - Mark the student as absent
   
2. **Time** (for Present only):
   - If you select "Present", a time input field appears
   - Enter the time the student should be marked present (e.g., 09:30 AM)
   - This time will be recorded for that attendance entry

3. Click **Save Attendance** to update the record

### Step 4: Export Attendance
1. Click the **Export Report** button
2. A CSV file will be downloaded with:
   - All student attendance data for the selected date
   - Student names included ✓
   - Filtered by selected department and year if applicable
   - Properly formatted for Excel/Sheets

## Technical Details

### Database Updates
When you edit attendance:
- **Present Records**: Updated in Firebase with the new timestamp
- **Absent Records**: Removed from attendance collection (since no attendance = absent)
- **Edit Metadata**: Tracks who edited and when (editedBy, editedAt fields)

### Modal HTML
```html
<div id="editAttendanceModal" class="modal">
    <!-- Input fields for status and time -->
    <!-- Save and Cancel buttons -->
</div>
```

### JavaScript Functions
- `editAttendance(recordId, rollNo, studentName)` - Opens edit modal
- `saveAttendanceEdit(e)` - Saves changes to database
- Status change listener - Shows/hides time input field

## Export Format Example

```
Student Name,Roll No,Department,Year,Time,Date
JOHN KUMAR,ST001,CSE,I,09:30:00 AM,01/02/2026
PRIYA SHARMA,ST002,CSE,I,09:45:00 AM,01/02/2026
AHMED KHAN,ST003,CSE,I,-,01/02/2026
```

## Benefits
✓ Admins can help students who forget their phones
✓ Manual corrections for recording errors
✓ Proper attribution with editedBy field
✓ Student names always included in exports
✓ Real-time data sync with Firebase

## Error Handling
- If date is not selected: Shows warning message
- If required fields are missing: Shows validation error
- If Firebase update fails: Shows error message with details
- Automatic refresh of attendance table after successful edit

## Notes
- Only admins can edit attendance records
- Edits are tracked with admin email and timestamp
- All changes are immediately reflected in the table and exports
- Time input uses 24-hour format (HH:MM)
