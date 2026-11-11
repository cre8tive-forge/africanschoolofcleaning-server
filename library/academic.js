export const ATTENDANCE_THRESHOLD = 0.5;
export const RESULT_WEIGHTS = { exam: 0.5, ca: 0.3, attendance: 0.2 };

export const attendancePercent = (sessions, userId) => {
  const required = sessions.filter(
    (session) =>
      session.status !== "CANCELLED" && new Date(session.endsAt).getTime() <= Date.now(),
  );
  if (!required.length) return null;
  const present = required.filter((session) =>
    session.attendance.some(
      (row) =>
        String(row.userId) === String(userId) &&
        (row.status === "PRESENT" || row.status === "LATE" || row.status === "EXCUSED"),
    ),
  ).length;
  return Math.round((present / required.length) * 100);
};

export const overallScore = ({ examScore, caScore, attendance }) => {
  if (examScore == null || caScore == null) return null;
  const total =
    examScore * RESULT_WEIGHTS.exam +
    caScore * RESULT_WEIGHTS.ca +
    attendance * RESULT_WEIGHTS.attendance;
  return Math.round(total);
};

export const publicQuestions = (questions = []) =>
  questions.map((question) => ({
    id: String(question._id),
    prompt: question.prompt,
    options: question.options,
  }));

export const scoreExam = (exam, answers = []) => {
  const questions = exam.questions || [];
  if (!questions.length) return 0;
  let correct = 0;
  questions.forEach((question) => {
    const answer = answers.find((item) => String(item.questionId) === String(question._id));
    if (answer && Number(answer.selectedIndex) === question.correctIndex) correct += 1;
  });
  return Math.round((correct / questions.length) * exam.maxScore);
};
