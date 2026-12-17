const User = require('../models/User');
const Student = require('../models/Student');
const Timetable = require('../models/Timetable');
const Note = require('../models/Note');
const Attendance = require('../models/Attendance');
const Subject = require('../models/Subject');

const ensureAdmin = async () => {
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@gmail.com').toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || 'admin@gmail.com';

  let admin = await User.findOne({ email: adminEmail });
  if (!admin) {
    console.log(`[Seed] Creating default Admin/Teacher: ${adminEmail}`);
    admin = new User({
      email: adminEmail,
      password: adminPassword,
      name: 'Faculty Administrator',
      role: 'admin',
    });
    await admin.save();
    console.log('[Seed] Admin user successfully created.');
  } else {
    const isSame = await admin.comparePassword(adminPassword);
    if (!isSame) {
      admin.password = adminPassword;
      await admin.save();
      console.log('[Seed] Admin password synchronized with env configuration.');
    }
    console.log(`[Seed] Admin user verified: ${admin.email}`);
  }
};

const ensureStudentsAndAttendance = async () => {
  const studentCount = await Student.countDocuments();
  if (studentCount === 0) {
    console.log('[Seed] Seeding sample student roster...');
    const sampleStudents = [
      { name: 'Aarav Sharma', rollNumber: 'CS2024-001', department: 'Computer Science & Engineering', semester: 'Semester 4', email: 'aarav@student.edu', registrationId: 'STU-CS2024001' },
      { name: 'Ananya Verma', rollNumber: 'CS2024-002', department: 'Computer Science & Engineering', semester: 'Semester 4', email: 'ananya@student.edu', registrationId: 'STU-CS2024002' },
      { name: 'Rohan Patel', rollNumber: 'CS2024-003', department: 'Computer Science & Engineering', semester: 'Semester 4', email: 'rohan@student.edu', registrationId: 'STU-CS2024003' },
      { name: 'Priya Nair', rollNumber: 'CS2024-004', department: 'Computer Science & Engineering', semester: 'Semester 4', email: 'priya@student.edu', registrationId: 'STU-CS2024004' },
      { name: 'Vikram Aditya', rollNumber: 'CS2024-005', department: 'Computer Science & Engineering', semester: 'Semester 4', email: 'vikram@student.edu', registrationId: 'STU-CS2024005' },
      { name: 'Sneha Kulkarni', rollNumber: 'CS2024-006', department: 'Computer Science & Engineering', semester: 'Semester 4', email: 'sneha@student.edu', registrationId: 'STU-CS2024006' },
      { name: 'Devendra Rao', rollNumber: 'CS2024-007', department: 'Computer Science & Engineering', semester: 'Semester 4', email: 'devendra@student.edu', registrationId: 'STU-CS2024007' },
      { name: 'Ishita Sen', rollNumber: 'CS2024-008', department: 'Computer Science & Engineering', semester: 'Semester 4', email: 'ishita@student.edu', registrationId: 'STU-CS2024008' },
      { name: 'Kavya Deshmukh', rollNumber: 'CS2024-009', department: 'Computer Science & Engineering', semester: 'Semester 6', email: 'kavya@student.edu', registrationId: 'STU-CS2024009' },
      { name: 'Manish Gupta', rollNumber: 'CS2024-010', department: 'Computer Science & Engineering', semester: 'Semester 6', email: 'manish@student.edu', registrationId: 'STU-CS2024010' },
      { name: 'Tanvi Joshi', rollNumber: 'CS2024-011', department: 'Information Technology', semester: 'Semester 2', email: 'tanvi@student.edu', registrationId: 'STU-CS2024011' },
      { name: 'Rahul Roy', rollNumber: 'CS2024-012', department: 'Information Technology', semester: 'Semester 2', email: 'rahul@student.edu', registrationId: 'STU-CS2024012' },
    ];
    const seededStudents = await Student.insertMany(sampleStudents);
    console.log(`[Seed] Seeded ${seededStudents.length} students.`);
  }

  // Ensure students without login accounts or registration IDs are provisioned
  const unprovisionedStudents = await Student.find({
    $or: [
      { userId: { $exists: false } },
      { userId: null },
      { registrationId: { $exists: false } },
      { registrationId: '' },
      { email: { $exists: false } },
      { email: '' },
    ],
  });

  if (unprovisionedStudents.length > 0) {
    console.log(`[Seed] Synchronizing credentials for ${unprovisionedStudents.length} student profile(s)...`);

    const candidateEmails = [];
    const candidateStudentIds = [];
    for (const st of unprovisionedStudents) {
      if (!st.registrationId) {
        st.registrationId = `STU-${st.rollNumber.replace(/[^A-Za-z0-9]/g, '')}`;
      }
      if (!st.email) {
        st.email = `${st.rollNumber.toLowerCase().replace(/[^a-z0-9]/g, '')}@snitn.edu`;
      }
      candidateEmails.push(st.email);
      candidateStudentIds.push(st._id);
    }

    const existingUsers = await User.find({
      $or: [
        { email: { $in: candidateEmails } },
        { studentId: { $in: candidateStudentIds } },
      ],
    })
      .select('_id email studentId')
      .lean();

    const userByEmail = new Map(existingUsers.map((u) => [u.email, u]));
    const userByStudentId = new Map(
      existingUsers.filter((u) => u.studentId).map((u) => [String(u.studentId), u])
    );

    const saveTasks = [];
    for (const st of unprovisionedStudents) {
      const existingAccount =
        userByStudentId.get(String(st._id)) || userByEmail.get(st.email);

      if (!existingAccount) {
        const studentUser = new User({
          email: st.email,
          password: 'student123',
          name: st.name,
          role: 'student',
          studentId: st._id,
        });
        st.userId = studentUser._id;
        saveTasks.push(
          studentUser.save().then(() => {
            console.log(`[Seed] Provisioned login account for ${st.name} (${st.email})`);
            return st.save();
          })
        );
      } else if (!st.userId) {
        st.userId = existingAccount._id;
        saveTasks.push(st.save());
      } else if (st.isModified()) {
        saveTasks.push(st.save());
      }
    }

    if (saveTasks.length > 0) {
      await Promise.all(saveTasks);
    }
  }

  // Seed Attendance records if none exist
  const attendanceCount = await Attendance.countDocuments();
  if (attendanceCount === 0) {
    const sem4Students = await Student.find({ semester: 'Semester 4' }).select('_id rollNumber name').lean();
    if (sem4Students.length > 0) {
      console.log('[Seed] Seeding initial attendance sessions for analytics...');
      const session1 = {
        date: '2026-10-27',
        subject: 'Data Structures & Algorithms',
        semester: 'Semester 4',
        records: sem4Students.map((s, idx) => ({
          studentId: s._id,
          rollNumber: s.rollNumber,
          name: s.name,
          status: idx === 2 || idx === 6 ? 'Absent' : 'Present',
        })),
      };

      const session2 = {
        date: '2026-10-28',
        subject: 'Database Management Systems',
        semester: 'Semester 4',
        records: sem4Students.map((s, idx) => ({
          studentId: s._id,
          rollNumber: s.rollNumber,
          name: s.name,
          status: idx === 4 ? 'Absent' : 'Present',
        })),
      };

      const session3 = {
        date: '2026-10-29',
        subject: 'Operating Systems',
        semester: 'Semester 4',
        records: sem4Students.map((s) => ({
          studentId: s._id,
          rollNumber: s.rollNumber,
          name: s.name,
          status: 'Present',
        })),
      };

      await Attendance.insertMany([session1, session2, session3]);
      console.log('[Seed] Seeded sample attendance records.');
    }
  }
};

const ensureTimetable = async () => {
  const timetableCount = await Timetable.countDocuments();
  if (timetableCount === 0) {
    console.log('[Seed] Seeding weekly timetable schedule...');
    const sampleTimetable = [
      { dayOfWeek: 'Monday', startTime: '09:00 AM', endTime: '10:00 AM', subject: 'Data Structures & Algorithms', semester: 'Semester 4', roomNumber: 'Lab 301' },
      { dayOfWeek: 'Monday', startTime: '10:15 AM', endTime: '11:15 AM', subject: 'Database Management Systems', semester: 'Semester 4', roomNumber: 'Hall 102' },
      { dayOfWeek: 'Monday', startTime: '01:30 PM', endTime: '02:30 PM', subject: 'Operating Systems', semester: 'Semester 4', roomNumber: 'Hall 204' },
      { dayOfWeek: 'Tuesday', startTime: '09:00 AM', endTime: '10:00 AM', subject: 'Computer Networks', semester: 'Semester 4', roomNumber: 'Hall 102' },
      { dayOfWeek: 'Tuesday', startTime: '11:30 AM', endTime: '12:30 PM', subject: 'Software Engineering', semester: 'Semester 4', roomNumber: 'Room 205' },
      { dayOfWeek: 'Wednesday', startTime: '09:00 AM', endTime: '10:00 AM', subject: 'Data Structures & Algorithms', semester: 'Semester 4', roomNumber: 'Lab 301' },
      { dayOfWeek: 'Wednesday', startTime: '10:15 AM', endTime: '11:15 AM', subject: 'Database Management Systems', semester: 'Semester 4', roomNumber: 'Hall 102' },
      { dayOfWeek: 'Thursday', startTime: '10:00 AM', endTime: '11:00 AM', subject: 'Operating Systems', semester: 'Semester 4', roomNumber: 'Hall 204' },
      { dayOfWeek: 'Thursday', startTime: '02:00 PM', endTime: '03:00 PM', subject: 'Computer Networks Lab', semester: 'Semester 4', roomNumber: 'Network Lab' },
      { dayOfWeek: 'Friday', startTime: '09:00 AM', endTime: '10:00 AM', subject: 'Database Management Systems', semester: 'Semester 4', roomNumber: 'Hall 102' },
      { dayOfWeek: 'Friday', startTime: '11:00 AM', endTime: '12:00 PM', subject: 'Data Structures & Algorithms', semester: 'Semester 4', roomNumber: 'Lab 301' },
      { dayOfWeek: 'Saturday', startTime: '10:00 AM', endTime: '11:30 AM', subject: 'Seminar & Project Mentorship', semester: 'Semester 4', roomNumber: 'Seminar Hall B' },
    ];
    await Timetable.insertMany(sampleTimetable);
    console.log(`[Seed] Seeded ${sampleTimetable.length} timetable slots.`);
  }
};

const ensureNotes = async () => {
  const noteCount = await Note.countDocuments();
  if (noteCount === 0) {
    console.log('[Seed] Seeding lecture notes and study material...');
    const sampleNotes = [
      {
        title: 'Unit 1: B-Trees and AVL Tree Balancing Algorithms',
        subject: 'Data Structures & Algorithms',
        semester: 'Semester 4',
        content: '### Core Topics Covered:\n- Balanced search trees vs unbalanced binary trees\n- AVL rotation cases (LL, RR, LR, RL) with balance factors\n- B-Tree insertion and node splitting rules\n- Time complexities: Search $O(\\log N)$, Insert $O(\\log N)$',
        resourceUrl: 'https://drive.google.com/file/d/sample-dsa-avl-notes/view',
      },
      {
        title: 'ACID Properties and Transaction Isolation Levels',
        subject: 'Database Management Systems',
        semester: 'Semester 4',
        content: '### Key Concepts in Transaction Processing:\n1. **Atomicity**: All-or-nothing execution via Write-Ahead Logging (WAL).\n2. **Consistency**: Preserving database integrity constraints.\n3. **Isolation**: Preventing dirty reads, non-repeatable reads, and phantom reads.\n4. **Durability**: Guaranteed state preservation after commit.',
        resourceUrl: 'https://drive.google.com/file/d/sample-dbms-acid/view',
      },
      {
        title: 'Process Synchronization and Peterson\'s Solution',
        subject: 'Operating Systems',
        semester: 'Semester 4',
        content: 'Critical Section Problem requirements:\n- Mutual Exclusion\n- Progress\n- Bounded Waiting\nIncludes code diagrams and hardware atomic test-and-set instructions.',
        resourceUrl: 'https://drive.google.com/file/d/sample-os-sync/view',
      },
    ];
    await Note.insertMany(sampleNotes);
    console.log(`[Seed] Seeded ${sampleNotes.length} notes.`);
  }
};

const ensureSubjects = async () => {
  const subjectCount = await Subject.countDocuments();
  if (subjectCount === 0) {
    console.log('[Seed] Initializing course & subject catalogue in database...');
    const initialCourses = [
      { name: 'Programming in C', code: 'CS101', department: 'Computer Science & Engineering', semester: 'Semester 1', academicYear: '2026', credits: 4, description: 'Fundamentals of C programming, pointers, and memory management' },
      { name: 'Object Oriented Programming', code: 'CS102', department: 'Computer Science & Engineering', semester: 'Semester 2', academicYear: '2026', credits: 4, description: 'Core OOP concepts in C++/Java, classes, inheritance, polymorphism' },
      { name: 'Data Structures & Algorithms', code: 'CS201', department: 'Computer Science & Engineering', semester: 'Semester 3', academicYear: '2026', credits: 4, description: 'Arrays, linked lists, trees, graphs, sorting, and asymptotic complexity' },
      { name: 'Operating Systems', code: 'CS203', department: 'Computer Science & Engineering', semester: 'Semester 4', academicYear: '2026', credits: 4, description: 'Processes, CPU scheduling, deadlocks, virtual memory, and file systems' },
      { name: 'Database Management Systems', code: 'CS202', department: 'Computer Science & Engineering', semester: 'Semester 4', academicYear: '2026', credits: 4, description: 'Relational algebra, SQL, normalization, transactions, and indexing' },
      { name: 'Computer Networks', code: 'CS204', department: 'Computer Science & Engineering', semester: 'Semester 5', academicYear: '2026', credits: 4, description: 'OSI and TCP/IP models, routing protocols, transport layer, socket programming' },
      { name: 'Web Technologies', code: 'CS205', department: 'Computer Science & Engineering', semester: 'Semester 6', academicYear: '2026', credits: 3, description: 'Modern full-stack web applications, REST APIs, HTML/CSS, React and Node.js' },
      { name: 'Artificial Intelligence', code: 'CS206', department: 'Computer Science & Engineering', semester: 'Semester 7', academicYear: '2026', credits: 4, description: 'Search algorithms, knowledge representation, neural networks, machine learning' },
      { name: 'Cloud Computing & DevOps', code: 'CS207', department: 'Computer Science & Engineering', semester: 'Semester 8', academicYear: '2026', credits: 3, description: 'Cloud architectures, containerization, Kubernetes, CI/CD pipelines' },
    ];
    await Subject.insertMany(initialCourses);
    console.log(`[Seed] Seeded ${initialCourses.length} academic courses in MongoDB.`);
  }
};

const seedInitialData = async () => {
  try {
    await Promise.all([
      ensureAdmin(),
      ensureStudentsAndAttendance(),
      ensureTimetable(),
      ensureNotes(),
      ensureSubjects(),
    ]);

    console.log('[Seed] Initialization completed successfully.');
  } catch (error) {
    console.error('[Seed] Error seeding initial data:', error);
  }
};

module.exports = { seedInitialData };
