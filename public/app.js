const studyPlanForm = document.getElementById("studyPlanForm");

studyPlanForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const subject = document.getElementById("subject").value.trim();
  const hoursPerDay = Number(
    document.getElementById("hoursPerDay").value
  );
  const days = Number(document.getElementById("days").value);

  let resultBox = document.getElementById("studyPlanResult");

  if (!resultBox) {
    resultBox = document.createElement("pre");
    resultBox.id = "studyPlanResult";
    studyPlanForm.after(resultBox);
  }

  resultBox.textContent = "Generating study plan...";

  try {
    const response = await authenticatedFetch("/api/study-plan", {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({
        subject,
        hoursPerDay,
        days
      })
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      resultBox.textContent =
        data.message || "Study plan generate nahi ho saka.";
      return;
    }

    const plan = data.studyPlan;

resultBox.innerHTML = `
  <h2>${plan.subject} Study Plan</h2>
  <p>Duration: ${plan.days} Days | ${plan.hoursPerDay} Hours Per Day</p>

  <div class="study-days">
    ${plan.plan.map((day) => `
      <div class="day-card">
        <h3>Day ${day.day}</h3>
        <p>${day.task}</p>
        <div class="study-hours">
          <span>Learning: ${day.learningHours} hours</span>
          <span>Practice: ${day.practiceHours} hours</span>
        </div>
      </div>
    `).join("")}
  </div>
`;
  } catch (error) {
    resultBox.textContent =
      "Server se connection nahi ho saka. Server running hai ya nahi check karo.";
    console.error(error);
  }
});

async function loadSavedStudyPlan() {
  const studyPlanForm = document.getElementById("studyPlanForm");
  let resultBox = document.getElementById("studyPlanResult");

  if (!resultBox && studyPlanForm) {
    resultBox = document.createElement("div");
    resultBox.id = "studyPlanResult";
    studyPlanForm.after(resultBox);
  }

  if (!resultBox) return;
  try {
    const response = await authenticatedFetch("/api/study-plan", {
      method: "GET",
      headers: getAuthHeaders()
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      resultBox.textContent =
        data.message || "Saved study plan load nahi ho saka.";
      return;
    }

    const plan = data.studyPlan;

    if (!plan) {
      resultBox.textContent = "Abhi koi saved study plan nahi hai.";
      return;
    }

    resultBox.innerHTML = `
      <h2>${plan.subject} Study Plan</h2>
      <p>Duration: ${plan.days} Days | ${plan.hoursPerDay} Hours Per Day</p>

      <div class="study-days">
        ${plan.plan.map((day) => `
          <div class="day-card">
            <h3>Day ${day.day}</h3>
            <p>${day.task}</p>
            <div class="study-hours">
              <span>Learning: ${day.learningHours} hours</span>
              <span>Practice: ${day.practiceHours} hours</span>
            </div>
          </div>
        `).join("")}
      </div>
    `;
  } catch (error) {
    resultBox.textContent = "Saved study plan load nahi ho saka.";
    console.error(error);
  }
}


loadSavedStudyPlan();

const explainForm = document.getElementById("explainForm");

explainForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const topic = document.getElementById("explainTopic").value.trim();
  const resultBox = document.getElementById("explanationResult");

  resultBox.textContent = "Generating explanation...";

function formatExplanation(markdown) {
  let text = String(markdown || "").replace(/\r\n/g, "\n");

  // Gemini ke escaped Markdown symbols aur line continuations clean karo
text = text
  .replace(/\\([*_#])/g, "$1")
  .replace(/\\(\d+)\./g, "$1.")
  .replace(/\\-/g, "-")
  .replace(/\\[ \t]*(?=\n|$)/g, "")
  .replace(/&#x20;/gi, " ")
  .replace(/&nbsp;/gi, " ");

  // HTML characters escape karo
  text = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  const lines = text.split("\n");
  const output = [];
  let paragraph = [];
  let listType = null;

  function flushParagraph() {
    if (paragraph.length) {
      output.push(`<p>${paragraph.join("<br>")}</p>`);
      paragraph = [];
    }
  }

  function closeList() {
    if (listType) {
      output.push(`</${listType}>`);
      listType = null;
    }
  }

  for (const originalLine of lines) {
    const line = originalLine.trim();

    if (!line) {
      flushParagraph();
      closeList();
      continue;
    }

    // Headings: # se #### tak
    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      closeList();

      const level = Math.min(heading[1].length, 3);
      output.push(`<h${level}>${heading[2]}</h${level}>`);
      continue;
    }

    // Horizontal line
    if (/^(---+|\*\*\*+)$/.test(line)) {
      flushParagraph();
      closeList();
      output.push("<hr>");
      continue;
    }

    // Bullet ya numbered list item
    const unordered = line.match(/^[-*]\s+(.+)$/);
    const ordered = line.match(/^\d+\.?\s+(.+)$/);

    if (unordered || ordered) {
      flushParagraph();

      const newListType = ordered ? "ol" : "ul";
      if (listType !== newListType) {
        closeList();
        output.push(`<${newListType}>`);
        listType = newListType;
      }

      output.push(`<li>${(unordered || ordered)[1]}</li>`);
      continue;
    }

    closeList();
    paragraph.push(line);
  }

  flushParagraph();
  closeList();

  // Bold aur italic formatting
  return output.join("\n")
    .replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, "<em>$1</em>");
}

  try {
    const response = await authenticatedFetch("/api/explain", {
  method: "POST",
  headers: getAuthHeaders(),
  body: JSON.stringify({ topic })
});

    const data = await response.json();
    console.log("RAW EXPLANATION:", data.explanation);
console.log("FORMATTED EXPLANATION:", formatExplanation(data.explanation));

    if (!response.ok || !data.success) {
      resultBox.textContent =
        data.message || "Explanation generate nahi ho saki.";
      return;
    }

    resultBox.innerHTML = formatExplanation(
  data.explanation || JSON.stringify(data, null, 2)
);

  } catch (error) {
    resultBox.textContent = "Server connection failed.";
    console.error(error);
  }
});


let generatedQuestions = [];

const mcqForm = document.getElementById("mcqForm");

mcqForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const topic = document.getElementById("mcqTopic").value.trim();
  const numberOfQuestions = Number(
    document.getElementById("numberOfQuestions").value
  );

  const resultBox = document.getElementById("mcqResult");

  resultBox.textContent = "Generating MCQs...";
  generatedQuestions = [];

  try {
   const response = await authenticatedFetch("/api/mcqs", {
  method: "POST",
  headers: getAuthHeaders(),
  body: JSON.stringify({
    topic,
    numberOfQuestions
  })
});

    const data = await response.json();

    if (!response.ok || !data.success) {
      resultBox.textContent =
        data.message || "MCQs generate nahi ho sake.";
      return;
    }

    generatedQuestions = data.questions;

    resultBox.replaceChildren();

    const heading = document.createElement("h2");
    heading.textContent = `${data.topic} Quiz`;
    resultBox.appendChild(heading);

    data.questions.forEach((question, index) => {
      const card = document.createElement("div");
      card.className = "day-card";

      const questionHeading = document.createElement("h3");
      questionHeading.textContent =
        `Question ${index + 1}: ${question.question}`;

      card.appendChild(questionHeading);

      Object.entries(question.options).forEach(([key, value]) => {
        const label = document.createElement("label");
        const radio = document.createElement("input");

        radio.type = "radio";
        radio.name = `question-${index}`;
        radio.value = key;

        label.appendChild(radio);
        label.appendChild(
          document.createTextNode(` ${key}. ${value}`)
        );

        card.appendChild(label);
        card.appendChild(document.createElement("br"));
      });

      resultBox.appendChild(card);
    });


    const submitButton = document.createElement("button");
    submitButton.textContent = "Submit Quiz";
    resultBox.appendChild(submitButton);

    submitButton.addEventListener("click", async () => {
      const answeredQuestions = generatedQuestions.map(
        (question, index) => {
          const selectedOption = document.querySelector(
            `input[name="question-${index}"]:checked`
          );

          return {
            correctAnswer: question.correctAnswer,
            userAnswer: selectedOption ? selectedOption.value : ""
          };
        }
      );

      submitButton.disabled = true;
      submitButton.textContent = "Submitting...";

      try {
        const response = await authenticatedFetch("/api/quiz/submit", {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({
            topic: data.topic,
            questions: answeredQuestions
          })
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
          alert(result.message || "Quiz submit nahi ho saka.");
          submitButton.disabled = false;
          submitButton.textContent = "Submit Quiz";
          return;
        }

        resultBox.innerHTML = "";

        const heading = document.createElement("h2");
        heading.textContent = "Quiz Result";

        const score = document.createElement("h3");
        score.textContent =
          `Your Score: ${result.result.correctAnswers}/${result.result.totalQuestions}`;

        const percentage = document.createElement("h3");
        percentage.textContent =
          `Percentage: ${result.result.percentage}%`;

        const recommendation = document.createElement("p");
        recommendation.textContent = result.recommendation;

        resultBox.append(
          heading,
          score,
          percentage,
          recommendation
        );

        const reviewHeading = document.createElement("h2");
        reviewHeading.textContent = "Answer Review";
        resultBox.appendChild(reviewHeading);

        generatedQuestions.forEach((question, index) => {
          const userAnswer = answeredQuestions[index].userAnswer;
          const isCorrect =
            userAnswer.toUpperCase() ===
            question.correctAnswer.toUpperCase();

          const reviewCard = document.createElement("div");
          reviewCard.className = "day-card";

          const questionText = document.createElement("h3");
          questionText.textContent =
            `Question ${index + 1}: ${question.question}`;

          const selectedAnswer = document.createElement("p");
          selectedAnswer.textContent =
            `Your Answer: ${userAnswer || "Not Answered"}`;

          const correctAnswer = document.createElement("p");
          correctAnswer.textContent =
            `Correct Answer: ${question.correctAnswer}`;

          const status = document.createElement("p");
          status.textContent = isCorrect ? "Correct!" : "Incorrect";

          const explanation = document.createElement("p");
          explanation.textContent =
            `Explanation: ${question.explanation}`;

          reviewCard.append(
            questionText,
            selectedAnswer,
            correctAnswer,
            status,
            explanation
          );

          resultBox.appendChild(reviewCard);
        });


      } catch (error) {
        alert("Server connection failed.");
        console.error(error);
        submitButton.disabled = false;
        submitButton.textContent = "Submit Quiz";
      }
    });

  } catch (error) {
    resultBox.textContent = "Server connection failed.";
    console.error(error);
  }
});

const loadHistoryBtn = document.getElementById("loadHistoryBtn");
const quizHistoryResult = document.getElementById("quizHistoryResult");

loadHistoryBtn.addEventListener("click", async () => {
  quizHistoryResult.textContent = "Loading quiz history...";

  try {
    const response = await authenticatedFetch("/api/quiz/history", {
  method: "GET",
  headers: getAuthHeaders(),
});
    const data = await response.json();

    if (!response.ok || !data.success) {
      quizHistoryResult.textContent =
        data.message || "Quiz history load nahi ho saki.";
      return;
    }

    quizHistoryResult.replaceChildren();

    if (!data.history || data.history.length === 0) {
      quizHistoryResult.textContent = "No quiz history available.";
      return;
    }

    data.history.forEach((quiz, index) => {
      const card = document.createElement("div");
      card.className = "day-card";

      const heading = document.createElement("h3");
      heading.textContent = `${index + 1}. ${quiz.topic}`;

      const score = document.createElement("p");
      score.textContent =
        `Score: ${quiz.correct_answers}/${quiz.total_questions}`;

      const percentage = document.createElement("p");
      percentage.textContent = `Percentage: ${quiz.percentage}%`;

      const date = document.createElement("p");
      date.textContent =
        `Date: ${new Date(quiz.created_at).toLocaleString()}`;

      card.append(heading, score, percentage, date);
      quizHistoryResult.appendChild(card);
    });

  } catch (error) {
    quizHistoryResult.textContent = "Server connection failed.";
    console.error(error);
  }
});

const loadDashboardBtn = document.getElementById("loadDashboardBtn");

loadDashboardBtn.addEventListener("click", async () => {
  loadDashboardBtn.disabled = true;
  loadDashboardBtn.textContent = "Loading...";

  try {
    const response = await authenticatedFetch("/api/dashboard", {
  method: "GET",
  headers: getAuthHeaders(),
});
    const data = await response.json();

    if (!response.ok || !data.success) {
      alert(data.message || "Dashboard load nahi ho saka.");
      return;
    }

    const dashboard = data.dashboard;
    document.getElementById("dashboardStatus").textContent =
  "Dashboard loaded successfully!";

    document.getElementById("totalQuizzes").textContent =
      dashboard.totalQuizzes;

    document.getElementById("averageScore").textContent =
      `${dashboard.averageScore}%`;

    document.getElementById("highestScore").textContent =
      `${dashboard.highestScore}%`;

    document.getElementById("totalStudyHours").textContent =
      dashboard.totalStudyHours;

    document.getElementById("totalStudyPlans").textContent =
      dashboard.totalStudyPlans;

    document.getElementById("weakTopics").textContent =
      dashboard.weakTopics;

  } catch (error) {
    alert("Server connection failed.");
    console.error(error);
  } finally {
    loadDashboardBtn.disabled = false;
    loadDashboardBtn.textContent = "Load Dashboard";
  }
});

loadDashboardBtn.click();

// Restore saved AI recommendation after page refresh
const savedRecommendation = localStorage.getItem("studyBuddyRecommendation");

if (savedRecommendation) {
  const resultBox = document.getElementById("recommendationResult");

  if (resultBox && window.marked && window.DOMPurify) {
    resultBox.innerHTML = DOMPurify.sanitize(
      marked.parse(savedRecommendation)
    );
  }
}


const recommendationBtn = document.getElementById("recommendationBtn");

recommendationBtn.addEventListener("click", async () => {
  const topic = document.getElementById("recommendationTopic").value.trim();
  const resultBox = document.getElementById("recommendationResult");

  if (!topic) {
    resultBox.textContent = "Please enter a topic.";
    return;
  }

  recommendationBtn.disabled = true;
  recommendationBtn.textContent = "Generating...";
  resultBox.textContent = "AI is preparing your improvement plan...";

  try {
    const response = await authenticatedFetch("/api/ai-recommendations", {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ topic })
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      resultBox.textContent = data.message || "Recommendation generate nahi hui.";
      return;
    }

    const recommendationText = `
# ${data.topic} Improvement Plan

**Total Attempts:** ${data.performance.totalAttempts}

**Average Score:** ${data.performance.averagePercentage}%

${data.aiRecommendation}
`;

resultBox.innerHTML = DOMPurify.sanitize(
  marked.parse(recommendationText)
);

localStorage.setItem(
  "studyBuddyRecommendation",
  recommendationText
);

  } catch (error) {
    console.error("AI Recommendation Error:", error);
    resultBox.textContent = "Server connection failed.";
  } finally {
    recommendationBtn.disabled = false;
    recommendationBtn.textContent = "Generate Improvement Plan";
  }
});

const loadDailyProgressBtn = document.getElementById(
  "loadDailyProgressBtn"
);

loadDailyProgressBtn.addEventListener("click", async () => {
  loadDailyProgressBtn.disabled = true;
  loadDailyProgressBtn.textContent = "Loading...";

  try {
    const response = await authenticatedFetch("/api/daily-progress", {
  method: "GET",
  headers: getAuthHeaders(),
});
    const data = await response.json();

    if (!response.ok || !data.success) {
      alert(data.message || "Daily progress load nahi ho saki.");
      return;
    }

    const progress = data.dailyProgress;

    document.getElementById("dailyTotalQuizzes").textContent =
      progress.totalQuizzes;

    document.getElementById("dailyAverageScore").textContent =
      `${progress.averageScore}%`;

    document.getElementById("dailyHighestScore").textContent =
      `${progress.highestScore}%`;

  } catch (error) {
    alert("Server connection failed.");
    console.error(error);
  } finally {
    loadDailyProgressBtn.disabled = false;
    loadDailyProgressBtn.textContent = "Load Daily Progress";
  }
});

const loadWeeklyProgressBtn = document.getElementById(
  "loadWeeklyProgressBtn"
);

loadWeeklyProgressBtn.addEventListener("click", async () => {
  loadWeeklyProgressBtn.disabled = true;
  loadWeeklyProgressBtn.textContent = "Loading...";

  try {
    const response = await authenticatedFetch("/api/weekly-progress", {
  method: "GET",
  headers: getAuthHeaders(),
});
    const data = await response.json();

    if (!response.ok || !data.success) {
      alert(data.message || "Weekly progress load nahi ho saki.");
      return;
    }

    const progress = data.weeklyProgress;

    document.getElementById("weeklyTotalQuizzes").textContent =
      progress.totalQuizzes;

    document.getElementById("weeklyAverageScore").textContent =
      `${progress.averageScore}%`;

    document.getElementById("weeklyHighestScore").textContent =
      `${progress.highestScore}%`;

    document.getElementById("weeklyStudyDays").textContent =
      progress.studyDays;

  } catch (error) {
    alert("Server connection failed.");
    console.error(error);
  } finally {
    loadWeeklyProgressBtn.disabled = false;
    loadWeeklyProgressBtn.textContent = "Load Weekly Progress";
  }
});

const loadStreakBtn = document.getElementById("loadStreakBtn");

loadStreakBtn.addEventListener("click", async () => {
  loadStreakBtn.disabled = true;
  loadStreakBtn.textContent = "Loading...";

  try {
    const response = await authenticatedFetch("/api/study-streak", {
  method: "GET",
  headers: getAuthHeaders(),
});
    const data = await response.json();

    if (!response.ok || !data.success) {
      alert(data.message || "Study streak load nahi ho saki.");
      return;
    }

    document.getElementById("currentStreak").textContent =
      `${data.studyStreak} Days`;

  } catch (error) {
    alert("Server connection failed.");
    console.error(error);
  } finally {
    loadStreakBtn.disabled = false;
    loadStreakBtn.textContent = "Check Study Streak";
  }
});


const loadActivitySummaryBtn = document.getElementById(
  "loadActivitySummaryBtn"
);

loadActivitySummaryBtn.addEventListener("click", async () => {
  loadActivitySummaryBtn.disabled = true;
  loadActivitySummaryBtn.textContent = "Loading...";

  try {
    const response = await authenticatedFetch("/api/activity-summary", {
  method: "GET",
  headers: getAuthHeaders(),
});
    const data = await response.json();

    if (!response.ok || !data.success) {
      alert(data.message || "Activity summary load nahi ho saki.");
      return;
    }

    const summary = data.activitySummary;

    document.getElementById("activityTotalQuizzes").textContent =
      summary.totalQuizzes;

    document.getElementById("activityTotalPlans").textContent =
      summary.totalStudyPlans;

    document.getElementById("activityTotalHours").textContent =
      summary.totalStudyHours;

    document.getElementById("activityStudyDays").textContent =
      summary.totalStudyDays;

  } catch (error) {
    alert("Server connection failed.");
    console.error(error);
  } finally {
    loadActivitySummaryBtn.disabled = false;
    loadActivitySummaryBtn.textContent = "Load Activity Summary";
  }
});


const loadRecentActivityBtn = document.getElementById(
  "loadRecentActivityBtn"
);

const recentActivityResult = document.getElementById(
  "recentActivityResult"
);

loadRecentActivityBtn.addEventListener("click", async () => {
  loadRecentActivityBtn.disabled = true;
  loadRecentActivityBtn.textContent = "Loading...";

  recentActivityResult.textContent = "Loading recent activity...";

  try {
   const response = await authenticatedFetch("/api/recent-activity", {
  method: "GET",
  headers: getAuthHeaders(),
});
    const data = await response.json();

    if (!response.ok || !data.success) {
      recentActivityResult.textContent =
        data.message || "Recent activity load nahi ho saki.";
      return;
    }

    recentActivityResult.replaceChildren();

    if (!data.recentActivity || data.recentActivity.length === 0) {
      recentActivityResult.textContent = "No recent activity available.";
      return;
    }

    data.recentActivity.forEach((activity, index) => {
      const card = document.createElement("div");
      card.className = "day-card";

      const heading = document.createElement("h3");
      heading.textContent = `${index + 1}. ${activity.topic}`;

      const score = document.createElement("p");
      score.textContent =
        `Score: ${activity.correct_answers}/${activity.total_questions}`;

      const percentage = document.createElement("p");
      percentage.textContent = `Percentage: ${activity.percentage}%`;

      const date = document.createElement("p");
      date.textContent =
        `Date: ${new Date(activity.created_at).toLocaleString()}`;

      card.append(heading, score, percentage, date);
      recentActivityResult.appendChild(card);
    });

  } catch (error) {
    recentActivityResult.textContent = "Server connection failed.";
    console.error(error);
  } finally {
    loadRecentActivityBtn.disabled = false;
    loadRecentActivityBtn.textContent = "Load Recent Activity";
  }
});



// Login and Signup tab switching

const showLoginBtn = document.getElementById("showLoginBtn");
const showSignupBtn = document.getElementById("showSignupBtn");

const loginForm = document.getElementById("loginForm");
const signupForm = document.getElementById("signupForm");

showLoginBtn.addEventListener("click", () => {
  loginForm.hidden = false;
  signupForm.hidden = true;
});

showSignupBtn.addEventListener("click", () => {
  signupForm.hidden = false;
  loginForm.hidden = true;
});

// Student Signup

signupForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const name = document.getElementById("signupName").value.trim();
  const email = document.getElementById("signupEmail").value.trim();
  const password = document.getElementById("signupPassword").value;

  const authMessage = document.getElementById("authMessage");

  try {
    const response = await fetch("/api/auth/signup", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name,
        email,
        password,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      authMessage.textContent = data.message || "Signup failed.";
      return;
    }

    localStorage.setItem("studyBuddyToken", data.token);
    localStorage.setItem("studyBuddyUser", JSON.stringify(data.user));

    authMessage.textContent = "Account created successfully!";
    showApplication();

    signupForm.reset();

  } catch (error) {
    console.error("Signup error:", error);
    authMessage.textContent = "Unable to connect to server.";
  }
});

// Student Login

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;

  const authMessage = document.getElementById("authMessage");

  try {
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email,
        password,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      authMessage.textContent = data.message || "Login failed.";
      return;
    }

    localStorage.setItem("studyBuddyToken", data.token);
    localStorage.setItem("studyBuddyUser", JSON.stringify(data.user));

    authMessage.textContent = "Login successful!";
    showApplication();

    loginForm.reset();

  } catch (error) {
    console.error("Login error:", error);
    authMessage.textContent = "Unable to connect to server.";
  }
});

// Show application after successful login

async function showApplication() {
  const token = localStorage.getItem("studyBuddyToken");

  if (!token) {
    authSection.hidden = false;
    appContent.hidden = true;
    document.getElementById("welcomeUser").textContent = "";
    return;
  }

  try {
    const response = await fetch("/api/auth/profile", {
      method: "GET",
      headers: getAuthHeaders(),
    });

    if (!response.ok) {
      localStorage.removeItem("studyBuddyToken");
localStorage.removeItem("studyBuddyUser");
localStorage.removeItem("studyBuddyRecommendation");

// Existing logout logic

      authSection.hidden = false;
      appContent.hidden = true;
      document.getElementById("welcomeUser").textContent = "";

      document.getElementById("authMessage").textContent =
        "Your session has expired. Please login again.";

      return;
    }

    const user = JSON.parse(localStorage.getItem("studyBuddyUser"));

    if (!user) {
      throw new Error("User information not found");
    }

    authSection.hidden = true;
    appContent.hidden = false;

    document.getElementById("welcomeUser").textContent =
      `Welcome, ${user.name}! 👋`;

      // Load saved study plan for the logged-in student
loadSavedStudyPlan();

    // Load student data after login
    loadDashboardBtn.click();
    loadDailyProgressBtn.click();
    loadWeeklyProgressBtn.click();
    loadStreakBtn.click();
    loadActivitySummaryBtn.click();
    loadRecentActivityBtn.click();
    loadHistoryBtn.click();

  } catch (error) {
    authSection.hidden = false;
    appContent.hidden = true;

    document.getElementById("authMessage").textContent =
      "Unable to verify your session. Please check your server and try again.";

    console.error("Session verification error:", error);
  }
}

// Check login status when page loads
showApplication();

// Add authentication token to API requests

function getAuthHeaders() {
  const token = localStorage.getItem("studyBuddyToken");

  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
}

// Student Logout

const logoutBtn = document.getElementById("logoutBtn");

logoutBtn.addEventListener("click", () => {
  localStorage.removeItem("studyBuddyToken");
  localStorage.removeItem("studyBuddyUser");

  showApplication();

  document.getElementById("authMessage").textContent =
    "You have logged out successfully.";
});

// Handle expired or invalid sessions

async function authenticatedFetch(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      ...getAuthHeaders(),
      ...options.headers,
    },
  });

  if (response.status === 401 || response.status === 403) {
    localStorage.removeItem("studyBuddyToken");
    localStorage.removeItem("studyBuddyUser");

    await showApplication();
  }

  return response;
}