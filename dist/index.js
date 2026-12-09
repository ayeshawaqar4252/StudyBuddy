import { pool } from "./db.js";
import "dotenv/config";
import express from "express";
import { GoogleGenAI } from "@google/genai";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
const app = express();
const PORT = 3000;
app.use(express.static("public"));
const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing in .env file");
}
const ai = new GoogleGenAI({
    apiKey: apiKey,
});
app.use(express.json());
function authenticateToken(req, res, next) {
    const authHeader = req.headers.authorization;
    const token = authHeader?.split(" ")[1];
    if (!token) {
        return res.status(401).json({
            success: false,
            message: "Access denied. Please login first.",
        });
    }
    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
        return res.status(500).json({
            success: false,
            message: "JWT_SECRET is not configured",
        });
    }
    try {
        const decoded = jwt.verify(token, jwtSecret);
        req.user = decoded;
        next();
    }
    catch {
        return res.status(403).json({
            success: false,
            message: "Invalid or expired token",
        });
    }
}
// Protected Test API
app.get("/api/auth/profile", authenticateToken, (req, res) => {
    return res.status(200).json({
        success: true,
        message: "Authentication successful",
        user: req.user,
    });
});
// User Signup API
app.post("/api/auth/signup", async (req, res) => {
    try {
        const { name, email, password } = req.body;
        if (!name || !email || !password) {
            return res.status(400).json({
                success: false,
                message: "Name, email and password are required",
            });
        }
        if (typeof name !== "string" ||
            typeof email !== "string" ||
            typeof password !== "string") {
            return res.status(400).json({
                success: false,
                message: "Invalid input format",
            });
        }
        const cleanName = name.trim();
        const cleanEmail = email.trim().toLowerCase();
        if (!cleanName || !cleanEmail) {
            return res.status(400).json({
                success: false,
                message: "Name and email cannot be empty",
            });
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid email address",
            });
        }
        if (password.length < 8) {
            return res.status(400).json({
                success: false,
                message: "Password must be at least 8 characters long",
            });
        }
        const existingUser = await pool.query("SELECT id FROM users WHERE email = $1", [cleanEmail]);
        if (existingUser.rows.length > 0) {
            return res.status(409).json({
                success: false,
                message: "Email is already registered",
            });
        }
        const passwordHash = await bcrypt.hash(password, 10);
        const result = await pool.query(`INSERT INTO users (name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, name, email, created_at`, [cleanName, cleanEmail, passwordHash]);
        const user = result.rows[0];
        const jwtSecret = process.env.JWT_SECRET;
        if (!jwtSecret) {
            throw new Error("JWT_SECRET is not configured");
        }
        const token = jwt.sign({ userId: user.id, email: user.email }, jwtSecret, { expiresIn: "7d" });
        return res.status(201).json({
            success: true,
            message: "Account created successfully",
            user,
            token,
        });
    }
    catch (error) {
        console.error("Signup error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to create account",
        });
    }
});
// User Login API
app.post("/api/auth/login", async (req, res) => {
    try {
        const { email, password } = req.body;
        if (typeof email !== "string" ||
            typeof password !== "string" ||
            !email.trim() ||
            !password) {
            return res.status(400).json({
                success: false,
                message: "Email and password are required",
            });
        }
        const cleanEmail = email.trim().toLowerCase();
        const result = await pool.query("SELECT id, name, email, password_hash FROM users WHERE email = $1", [cleanEmail]);
        if (result.rows.length === 0) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password",
            });
        }
        const user = result.rows[0];
        const passwordMatch = await bcrypt.compare(password, user.password_hash);
        if (!passwordMatch) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password",
            });
        }
        const jwtSecret = process.env.JWT_SECRET;
        if (!jwtSecret) {
            throw new Error("JWT_SECRET is not configured");
        }
        const token = jwt.sign({ userId: user.id, email: user.email }, jwtSecret, { expiresIn: "7d" });
        return res.status(200).json({
            success: true,
            message: "Login successful",
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
            },
            token,
        });
    }
    catch (error) {
        console.error("Login error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to login",
        });
    }
});
// Home route
app.get("/", (_req, res) => {
    res.send("Welcome to StudyBuddy AI Study Agent!");
});
// Health route
app.get("/api/health", (_req, res) => {
    res.json({
        success: true,
        message: "StudyBuddy API is working!",
        status: "Online",
    });
});
// AI Dynamic Study Plan route with Database Saving
app.post("/api/study-plan", authenticateToken, async (req, res) => {
    try {
        const { subject, hoursPerDay, days } = req.body;
        if (typeof subject !== "string" ||
            !subject.trim() ||
            typeof hoursPerDay !== "number" ||
            hoursPerDay <= 0 ||
            !Number.isInteger(days) ||
            days < 1 ||
            days > 30) {
            return res.status(400).json({
                success: false,
                message: "Please provide a subject, positive hoursPerDay, and days between 1 and 30",
            });
        }
        const response = await ai.models.generateContent({
            model: "gemini-3.5-flash-lite",
            contents: `Create a study plan for a BS Information Technology student.

Subject: ${subject}
Duration: ${days} days
Study time per day: ${hoursPerDay} hours

Create exactly ${days} daily tasks. Make the tasks specific to the subject and arrange them from basic concepts to revision and practice.

Return only valid JSON in this format:
{
  "plan": [
    {
      "day": 1,
      "task": "A specific study task"
    }
  ]
}`,
        });
        const generatedText = response.text;
        if (!generatedText) {
            return res.status(500).json({
                success: false,
                message: "Gemini did not generate a study plan",
            });
        }
        const cleanedText = generatedText
            .replace(/```json/g, "")
            .replace(/```/g, "")
            .trim();
        const planData = JSON.parse(cleanedText);
        if (!Array.isArray(planData.plan) ||
            planData.plan.length !== days) {
            return res.status(500).json({
                success: false,
                message: "Gemini returned an incomplete study plan",
            });
        }
        const validPlan = planData.plan.every((item, index) => item &&
            item.day === index + 1 &&
            typeof item.task === "string" &&
            item.task.trim().length > 0);
        if (!validPlan) {
            return res.status(500).json({
                success: false,
                message: "Gemini returned incomplete study tasks",
            });
        }
        const plan = planData.plan.map((item, index) => ({
            day: index + 1,
            task: item.task,
            estimatedHours: hoursPerDay,
            learningHours: Number((hoursPerDay * 0.6).toFixed(2)),
            practiceHours: Number((hoursPerDay * 0.4).toFixed(2)),
        }));
        await pool.query(`INSERT INTO study_plans
    (user_id, subject, hours_per_day, total_days, plan)
   VALUES ($1, $2, $3, $4, $5)`, [
            req.user.userId,
            subject.trim(),
            hoursPerDay,
            days,
            JSON.stringify(plan)
        ]);
        res.json({
            success: true,
            message: "AI study plan created and saved successfully",
            studyPlan: {
                subject,
                hoursPerDay,
                days,
                plan,
            },
            saved: true,
        });
    }
    catch (error) {
        console.error("Gemini study plan error:", error);
        res.status(500).json({
            success: false,
            message: "Unable to generate or save study plan. Please try again.",
        });
    }
});
// Get latest saved study plan for the logged-in user
app.get("/api/study-plan", authenticateToken, async (req, res) => {
    try {
        const result = await pool.query(`SELECT subject, hours_per_day, total_days, plan
       FROM study_plans
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 1`, [req.user.userId]);
        if (result.rows.length === 0) {
            return res.json({
                success: true,
                studyPlan: null,
                message: "No saved study plan found",
            });
        }
        const savedPlan = result.rows[0];
        res.json({
            success: true,
            studyPlan: {
                subject: savedPlan.subject,
                hoursPerDay: Number(savedPlan.hours_per_day),
                days: Number(savedPlan.total_days),
                plan: savedPlan.plan,
            },
        });
    }
    catch (error) {
        console.error("Get study plan error:", error);
        res.status(500).json({
            success: false,
            message: "Unable to load saved study plan",
        });
    }
});
// AI Topic Explainer using Gemini
app.post("/api/explain", authenticateToken, async (req, res) => {
    try {
        const { topic } = req.body;
        if (!topic || typeof topic !== "string" || !topic.trim()) {
            return res.status(400).json({
                success: false,
                message: "Please provide a valid topic",
            });
        }
        const response = await ai.models.generateContent({
            model: "gemini-3.5-flash-lite",
            contents: `You are StudyBuddy, a friendly AI tutor.

Explain the following academic topic for a BS Information Technology student: ${topic}

Use:
1. Simple English
2. Clear headings
3. Easy examples
4. Important points
5. A short summary at the end`,
        });
        res.json({
            success: true,
            topic,
            explanation: response.text ?? "No explanation was generated.",
        });
    }
    catch (error) {
        console.error("Gemini explanation error:", error);
        res.status(500).json({
            success: false,
            message: "Unable to generate explanation. Please try again.",
        });
    }
});
// AI MCQ Generator using Gemini
app.post("/api/mcqs", authenticateToken, async (req, res) => {
    try {
        const { topic, numberOfQuestions } = req.body;
        if (!topic || typeof topic !== "string" || !topic.trim()) {
            return res.status(400).json({
                success: false,
                message: "Please provide a valid topic",
            });
        }
        const count = Number(numberOfQuestions) || 5;
        if (!Number.isInteger(count) || count < 1 || count > 10) {
            return res.status(400).json({
                success: false,
                message: "numberOfQuestions must be between 1 and 10",
            });
        }
        const response = await ai.models.generateContent({
            model: "gemini-3.5-flash-lite",
            contents: `Create ${count} fresh and varied multiple-choice questions about "${topic}" for a BS Information Technology student.

Important instructions:
- Generate original questions with different wording and concepts.
- Avoid repeating the same concept in one quiz.
- Use a mix of conceptual, practical, and application-based questions.
- Vary difficulty from easy to moderate and challenging.
- Make sure every question has only one clearly correct answer.
- Randomize correct answer positions across A, B, C, and D.
- Generate a fresh set on every request.
- Keep every question short, ideally one sentence and maximum 2 lines.
- Use simple and clear English suitable for BS IT students.
- Avoid lengthy scenarios and unnecessary background information.
- Keep each option short and understandable.
- Do not sacrifice technical accuracy for shorter wording.

For each question, provide:
- The question
- Four options labelled A, B, C, and D
- The correct answer
- A short explanation of why it is correct

Return only valid JSON in this format:
{
  "questions": [
    {
      "question": "Question text",
      "options": {
        "A": "Option A",
        "B": "Option B",
        "C": "Option C",
        "D": "Option D"
      },
      "correctAnswer": "A",
      "explanation": "Short explanation"
    }
  ]
}`,
        });
        const generatedText = response.text;
        if (!generatedText) {
            return res.status(500).json({
                success: false,
                message: "Gemini did not return any MCQs",
            });
        }
        const cleanedText = generatedText
            .replace(/```json/g, "")
            .replace(/```/g, "")
            .trim();
        const mcqData = JSON.parse(cleanedText);
        res.json({
            success: true,
            topic,
            questions: mcqData.questions,
        });
    }
    catch (error) {
        console.error("Gemini MCQ error:", error);
        res.status(500).json({
            success: false,
            message: "Unable to generate MCQs. Please try again.",
        });
    }
});
// Quiz Performance Tracking with Database Saving
app.post("/api/quiz/submit", authenticateToken, async (req, res) => {
    try {
        const { topic, questions } = req.body;
        if (!topic ||
            typeof topic !== "string" ||
            !Array.isArray(questions) ||
            questions.length === 0) {
            return res.status(400).json({
                success: false,
                message: "topic and a non-empty questions array are required",
            });
        }
        const validQuestions = questions.every((question) => question &&
            typeof question.correctAnswer === "string" &&
            typeof question.userAnswer === "string");
        if (!validQuestions) {
            return res.status(400).json({
                success: false,
                message: "Each question must include correctAnswer and userAnswer",
            });
        }
        const totalQuestions = questions.length;
        const correctCount = questions.filter((question) => question.userAnswer.trim().toUpperCase() ===
            question.correctAnswer.trim().toUpperCase()).length;
        const incorrectCount = totalQuestions - correctCount;
        const percentage = Math.round((correctCount / totalQuestions) * 100);
        let recommendation;
        if (percentage < 50) {
            recommendation = `You should revise ${topic} from the basics and practice more questions.`;
        }
        else if (percentage < 75) {
            recommendation = `You have a fair understanding of ${topic}. Revise the difficult parts and practice more.`;
        }
        else {
            recommendation = `Good job! You have a strong understanding of ${topic}. Keep reviewing it to maintain your progress.`;
        }
        await pool.query(`INSERT INTO quiz_results
    (user_id, topic, total_questions, correct_answers, incorrect_answers, percentage, recommendation)
   VALUES ($1, $2, $3, $4, $5, $6, $7)`, [
            req.user.userId,
            topic.trim(),
            totalQuestions,
            correctCount,
            incorrectCount,
            percentage,
            recommendation,
        ]);
        res.json({
            success: true,
            topic,
            result: {
                totalQuestions,
                correctAnswers: correctCount,
                incorrectAnswers: incorrectCount,
                percentage,
            },
            recommendation,
            saved: true,
        });
    }
    catch (error) {
        console.error("Quiz submission error:", error);
        res.status(500).json({
            success: false,
            message: "Unable to submit quiz. Please try again.",
        });
    }
});
// Get Quiz History
app.get("/api/quiz/history", authenticateToken, async (req, res) => {
    try {
        const result = await pool.query(`SELECT * FROM quiz_results
   WHERE user_id = $1
   ORDER BY created_at DESC`, [req.user.userId]);
        res.json({
            success: true,
            total: result.rows.length,
            history: result.rows,
        });
    }
    catch (error) {
        console.error("Quiz history error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to retrieve quiz history",
        });
    }
});
// Get All Study Plans
app.get("/api/study-plans", authenticateToken, async (req, res) => {
    try {
        const result = await pool.query(`SELECT * FROM study_plans
   WHERE user_id = $1
   ORDER BY created_at DESC`, [req.user.userId]);
        res.json({
            success: true,
            total: result.rows.length,
            studyPlans: result.rows,
        });
    }
    catch (error) {
        console.error("Study plans retrieval error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to retrieve study plans",
        });
    }
});
// Get Weak Topics
app.get("/api/weak-topics", authenticateToken, async (req, res) => {
    try {
        const result = await pool.query(`SELECT
     topic,
     COUNT(*) AS total_attempts,
     ROUND(AVG(percentage), 2) AS average_percentage
   FROM quiz_results
   WHERE user_id = $1
   GROUP BY topic
   HAVING AVG(percentage) < 60
   ORDER BY average_percentage ASC`, [req.user.userId]);
        res.json({
            success: true,
            total: result.rows.length,
            weakTopics: result.rows,
        });
    }
    catch (error) {
        console.error("Weak topics error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to retrieve weak topics",
        });
    }
});
// AI Weak Topic Improvement Plan
app.post("/api/ai-recommendations", authenticateToken, async (req, res) => {
    try {
        const { topic } = req.body;
        if (!topic || typeof topic !== "string" || !topic.trim()) {
            return res.status(400).json({
                success: false,
                message: "A valid topic is required",
            });
        }
        // Get student's performance from database
        const result = await pool.query(`SELECT
     COUNT(*) AS total_attempts,
     ROUND(AVG(percentage), 2) AS average_percentage
   FROM quiz_results
   WHERE user_id = $1
   AND LOWER(topic) = LOWER($2)`, [req.user.userId, topic.trim()]);
        if (Number(result.rows[0].total_attempts) === 0) {
            return res.status(404).json({
                success: false,
                message: "No quiz history found for this topic",
            });
        }
        const { total_attempts, average_percentage } = result.rows[0];
        const prompt = `
You are an AI study tutor.

A student needs help improving in this subject: ${topic}

Student performance:
Total quiz attempts: ${total_attempts}
Average score: ${average_percentage}%

Create a personalized improvement plan.

Include:
1. Topics to revise
2. Important concepts to understand
3. Daily practice activities
4. Revision strategy
5. Tips to improve quiz performance

Give practical and student-friendly advice.
`;
        let response;
        for (let attempt = 1; attempt <= 3; attempt++) {
            try {
                response = await ai.models.generateContent({
                    model: "gemini-3.5-flash-lite",
                    contents: prompt,
                });
                break;
            }
            catch (error) {
                console.error(`Gemini attempt ${attempt} failed:`, error);
                if (attempt === 3) {
                    throw error;
                }
                await new Promise((resolve) => setTimeout(resolve, 3000));
            }
        }
        res.json({
            success: true,
            topic,
            performance: {
                totalAttempts: Number(total_attempts),
                averagePercentage: Number(average_percentage),
            },
            aiRecommendation: response?.text ?? "",
        });
    }
    catch (error) {
        console.error("AI recommendation error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to generate AI recommendation",
        });
    }
});
// Dashboard API
app.get("/api/dashboard", authenticateToken, async (req, res) => {
    try {
        const [quizResult, averageResult, highestResult, totalHoursResult, studyPlanResult, weakTopicResult, recentQuizResult,] = await Promise.all([
            // 1. Total Quizzes
            pool.query(`SELECT COUNT(*) AS total
     FROM quiz_results
     WHERE user_id = $1`, [req.user.userId]),
            // 2. Average Score
            pool.query(`SELECT COALESCE(ROUND(AVG(percentage), 2), 0) AS average
     FROM quiz_results
     WHERE user_id = $1`, [req.user.userId]),
            // 3. Highest Score
            pool.query(`SELECT COALESCE(MAX(percentage), 0) AS highest
     FROM quiz_results
     WHERE user_id = $1`, [req.user.userId]),
            // 4. Total Study Hours
            pool.query(`SELECT COALESCE(
       SUM(hours_per_day * total_days), 0
     ) AS total_hours
     FROM study_plans
     WHERE user_id = $1`, [req.user.userId]),
            // 5. Total Study Plans
            pool.query(`SELECT COUNT(*) AS total
     FROM study_plans
     WHERE user_id = $1`, [req.user.userId]),
            // 6. Weak Topics
            pool.query(`SELECT COUNT(*) AS total
     FROM (
       SELECT topic
       FROM quiz_results
       WHERE user_id = $1
       GROUP BY topic
       HAVING AVG(percentage) < 60
     ) AS weak_topics`, [req.user.userId]),
            // 7. Recent Quizzes
            pool.query(`SELECT
       id,
       topic,
       percentage,
       created_at
     FROM quiz_results
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT 5`, [req.user.userId]),
        ]);
        res.json({
            success: true,
            dashboard: {
                totalQuizzes: Number(quizResult.rows[0].total),
                averageScore: Number(averageResult.rows[0].average),
                highestScore: Number(highestResult.rows[0].highest),
                totalStudyHours: Number(totalHoursResult.rows[0].total_hours),
                totalStudyPlans: Number(studyPlanResult.rows[0].total),
                weakTopics: Number(weakTopicResult.rows[0].total),
                recentQuizzes: recentQuizResult.rows.map((quiz) => ({
                    ...quiz,
                    percentage: Number(quiz.percentage),
                })),
            },
        });
    }
    catch (error) {
        console.error("Dashboard API error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to load dashboard data",
        });
    }
});
// Daily Study Progress API
app.get("/api/daily-progress", authenticateToken, async (req, res) => {
    try {
        const result = await pool.query(`SELECT
     COUNT(*) AS total_quizzes,
     COALESCE(ROUND(AVG(percentage), 2), 0) AS average_score,
     COALESCE(MAX(percentage), 0) AS highest_score
   FROM quiz_results
   WHERE user_id = $1
   AND DATE(created_at) = CURRENT_DATE`, [req.user.userId]);
        res.json({
            success: true,
            dailyProgress: {
                totalQuizzes: Number(result.rows[0].total_quizzes),
                averageScore: Number(result.rows[0].average_score),
                highestScore: Number(result.rows[0].highest_score),
            },
        });
    }
    catch (error) {
        console.error("Daily progress error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to retrieve daily progress",
        });
    }
});
// Weekly Study Progress API
app.get("/api/weekly-progress", authenticateToken, async (req, res) => {
    try {
        const result = await pool.query(`SELECT
     COUNT(*) AS total_quizzes,
     COALESCE(ROUND(AVG(percentage), 2), 0) AS average_score,
     COALESCE(MAX(percentage), 0) AS highest_score,
     COUNT(DISTINCT DATE(created_at)) AS study_days
   FROM quiz_results
   WHERE user_id = $1
     AND created_at >= CURRENT_DATE - INTERVAL '6 days'
     AND created_at < CURRENT_DATE + INTERVAL '1 day'`, [req.user.userId]);
        res.json({
            success: true,
            weeklyProgress: {
                totalQuizzes: Number(result.rows[0].total_quizzes),
                averageScore: Number(result.rows[0].average_score),
                highestScore: Number(result.rows[0].highest_score),
                studyDays: Number(result.rows[0].study_days),
            },
        });
    }
    catch (error) {
        console.error("Weekly progress error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to retrieve weekly progress",
        });
    }
});
// Study Streak API
app.get("/api/study-streak", authenticateToken, async (req, res) => {
    try {
        const result = await pool.query(`WITH study_dates AS (
     SELECT DISTINCT DATE(created_at) AS study_date
     FROM quiz_results
     WHERE user_id = $1
       AND DATE(created_at) <= CURRENT_DATE
   ),
   latest_study AS (
     SELECT MAX(study_date) AS latest_date
     FROM study_dates
   ),
   ranked_dates AS (
     SELECT
       study_date,
       ROW_NUMBER() OVER (ORDER BY study_date DESC) AS day_number
     FROM study_dates
   )
   SELECT COUNT(*) AS streak
   FROM ranked_dates, latest_study
   WHERE study_date = latest_date - (day_number - 1)::INTEGER
     AND latest_date >= CURRENT_DATE - 1`, [req.user.userId]);
        res.json({
            success: true,
            studyStreak: Number(result.rows[0].streak),
        });
    }
    catch (error) {
        console.error("Study streak error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to retrieve study streak",
        });
    }
});
// Study Activity Summary API
app.get("/api/activity-summary", authenticateToken, async (req, res) => {
    try {
        const result = await pool.query(`SELECT
     (SELECT COUNT(*)
      FROM quiz_results
      WHERE user_id = $1) AS total_quizzes,

     (SELECT COUNT(*)
      FROM study_plans
      WHERE user_id = $1) AS total_study_plans,

     (SELECT COALESCE(SUM(hours_per_day * total_days), 0)
      FROM study_plans
      WHERE user_id = $1) AS total_study_hours,

     (SELECT COUNT(DISTINCT DATE(created_at))
      FROM quiz_results
      WHERE user_id = $1) AS total_study_days`, [req.user.userId]);
        res.json({
            success: true,
            activitySummary: {
                totalQuizzes: Number(result.rows[0].total_quizzes),
                totalStudyPlans: Number(result.rows[0].total_study_plans),
                totalStudyHours: Number(result.rows[0].total_study_hours),
                totalStudyDays: Number(result.rows[0].total_study_days),
            },
        });
    }
    catch (error) {
        console.error("Activity summary error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to retrieve activity summary",
        });
    }
});
// Recent Activity API
app.get("/api/recent-activity", authenticateToken, async (req, res) => {
    try {
        const result = await pool.query(`SELECT
     id,
     topic,
     total_questions,
     correct_answers,
     incorrect_answers,
     percentage,
     created_at
   FROM quiz_results
   WHERE user_id = $1
   ORDER BY created_at DESC
   LIMIT 5`, [req.user.userId]);
        res.json({
            success: true,
            total: result.rows.length,
            recentActivity: result.rows.map((quiz) => ({
                ...quiz,
                percentage: Number(quiz.percentage),
            })),
        });
    }
    catch (error) {
        console.error("Recent activity error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to retrieve recent activity",
        });
    }
});
// Delete All Quiz History API
app.delete("/api/quiz/history", authenticateToken, async (req, res) => {
    try {
        await pool.query("DELETE FROM quiz_results WHERE user_id = $1", [req.user.userId]);
        res.json({
            success: true,
            message: "All quiz history deleted successfully",
        });
    }
    catch (error) {
        console.error("Delete quiz history error:", error);
        res.status(500).json({
            success: false,
            message: "Failed to delete quiz history",
        });
    }
});
// Start server
app.listen(PORT, "0.0.0.0", () => {
    console.log(`StudyBuddy server is running on http://localhost:${PORT}`);
});
//# sourceMappingURL=index.js.map

// --- Telegram Bot (Polling) ---
import https from "node:https";

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
let telegramOffset = 0;

function tgHttpsJson(urlStr, method = "GET", body = null, timeoutMs = 35000) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const payload = body ? JSON.stringify(body) : null;
    const req = https.request(
      {
        hostname: u.hostname,
        port: u.port || 443,
        path: u.pathname + u.search,
        method,
        family: 4,
        timeout: timeoutMs,
        headers: payload
          ? {
              "Content-Type": "application/json",
              "Content-Length": Buffer.byteLength(payload),
            }
          : {},
      },
      (res) => {
        let out = "";
        res.on("data", (chunk) => { out += chunk; });
        res.on("end", () => {
          try {
            resolve(JSON.parse(out));
          } catch {
            resolve({ ok: false, out });
          }
        });
      }
    );
    req.on("timeout", () => req.destroy(new Error("Timeout after " + timeoutMs + "ms")));
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function tgSend(method, payload) {
  return tgHttpsJson(
    "https://api.telegram.org/bot" + TELEGRAM_BOT_TOKEN + "/" + method,
    "POST",
    payload,
    20000
  );
}

async function studyReply(promptText) {
  const res = await ai.models.generateContent({
    model: "gemini-3.5-flash-lite",
    contents:
      "You are StudyBuddy, a helpful AI study assistant for BS IT students. Keep answers clear, structured, and concise for Telegram.\n\n" +
      promptText,
  });
  return String(res.text || "Sorry, I could not generate a response right now.").slice(0, 4000);
}

async function onTgMessage(msg) {
  const chatId = msg.chat?.id;
  const text = msg.text?.trim();
  if (!chatId || !text) return;

  if (text === "/start") {
    await tgSend("sendMessage", {
      chat_id: chatId,
      text: "Assalam-o-Alaikum! Welcome to StudyBuddy AI. Send any question or use /explain <topic> or /plan <subject> <days> <hours>.",
    });
    return;
  }

  if (text.startsWith("/explain")) {
    const topic = text.replace(/^\/explain\s*/i, "").trim();
    if (!topic) {
      await tgSend("sendMessage", { chat_id: chatId, text: "Example: /explain Binary Search Tree" });
      return;
    }
    await tgSend("sendChatAction", { chat_id: chatId, action: "typing" });
    const ans = await studyReply("Explain clearly with examples and summary: " + topic);
    await tgSend("sendMessage", { chat_id: chatId, text: ans });
    return;
  }

  if (text.startsWith("/plan")) {
    const parts = text.replace(/^\/plan\s*/i, "").trim().split(/\s+/);
    const hours = Number(parts[parts.length - 1]);
    const days = Number(parts[parts.length - 2]);
    const subject = parts.slice(0, -2).join(" ").trim();
    if (!subject || !Number.isInteger(days) || days < 1 || days > 30 || !(hours > 0)) {
      await tgSend("sendMessage", {
        chat_id: chatId,
        text: "Usage: /plan <subject> <days> <hours> (e.g., /plan DBMS 5 2)",
      });
      return;
    }
    await tgSend("sendChatAction", { chat_id: chatId, action: "typing" });
    const plan = await studyReply("Create a " + days + "-day study plan (" + hours + "h/day) for BS IT on \"" + subject + "\".");
    await tgSend("sendMessage", { chat_id: chatId, text: plan });
    return;
  }

  await tgSend("sendChatAction", { chat_id: chatId, action: "typing" });
  const reply = await studyReply(text);
  await tgSend("sendMessage", { chat_id: chatId, text: reply });
}

async function startTelegramPolling() {
  if (!TELEGRAM_BOT_TOKEN) {
    console.log("TELEGRAM_BOT_TOKEN not set; polling disabled.");
    return;
  }
  console.log("Telegram bot polling started...");
  while (true) {
    try {
      const url =
        "https://api.telegram.org/bot" +
        TELEGRAM_BOT_TOKEN +
        "/getUpdates?timeout=25&offset=" +
        telegramOffset;
      const data = await tgHttpsJson(url, "GET", null, 35000);
      if (data?.ok && Array.isArray(data.result)) {
        for (const u of data.result) {
          telegramOffset = u.update_id + 1;
          if (u.message) {
            await onTgMessage(u.message);
          }
        }
      }
    } catch (err) {
      console.error("Telegram polling error:", err.message || err);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

startTelegramPolling();
