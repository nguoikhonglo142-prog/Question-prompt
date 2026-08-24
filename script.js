const STORAGE_KEY = 'quizAdminAppState';

const DEFAULT_QUESTIONS = [
  {
    id: 'q1',
    type: 'multiple-choice',
    text: 'Thủ đô của Việt Nam là gì?',
    options: ['Hà Nội', 'Huế', 'Đà Nẵng', 'Sài Gòn'],
    correct: 'Hà Nội',
  },
  {
    id: 'q2',
    type: 'multiple-choice',
    text: 'Mặt Trời quay quanh Trái Đất theo đúng khoa học?',
    options: ['Đúng', 'Sai'],
    correct: 'Sai',
  },
  {
    id: 'q3',
    type: 'multiple-choice',
    text: '2 + 2 x 2 bằng bao nhiêu?',
    options: ['4', '6', '8', '10'],
    correct: '6',
  },
  {
    id: 'q4',
    type: 'multiple-choice',
    text: 'HTML được dùng để làm gì?',
    options: ['Tạo kiểu cho trang', 'Xây dựng cấu trúc trang web', 'Chạy máy tính', 'Lưu dữ liệu'],
    correct: 'Xây dựng cấu trúc trang web',
  },
];

function getQuestionAttemptsAllowed(question) {
  const attemptsAllowed = Number(question?.attemptsAllowed);
  return Number.isInteger(attemptsAllowed) && attemptsAllowed > 0 ? attemptsAllowed : 1;
}

const DEFAULT_ACCOUNTS = {
  admin: { password: 'quyenf', role: 'admin' },
  user: { password: 'user123', role: 'user' },
};

const DEFAULT_SETTINGS = {
  examMinutes: 10,
};

const state = loadState();
let currentUser = null;
let editingQuestionId = null;
let quizTimerInterval = null;
let examDeadline = null;

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      return {
        attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
        questions: Array.isArray(parsed.questions) && parsed.questions.length
          ? parsed.questions.map((question) => ({ ...question, attemptsAllowed: getQuestionAttemptsAllowed(question) }))
          : JSON.parse(JSON.stringify(DEFAULT_QUESTIONS)).map((question) => ({ ...question, attemptsAllowed: 1 })),
        accounts: parsed.accounts && Object.keys(parsed.accounts).length ? parsed.accounts : JSON.parse(JSON.stringify(DEFAULT_ACCOUNTS)),
        settings: {
          ...DEFAULT_SETTINGS,
          ...(parsed.settings || {}),
        },
      };
    } catch (error) {
      console.error('Lỗi parse state', error);
    }
  }

  return {
    attempts: [],
    questions: JSON.parse(JSON.stringify(DEFAULT_QUESTIONS)),
    accounts: JSON.parse(JSON.stringify(DEFAULT_ACCOUNTS)),
    settings: { ...DEFAULT_SETTINGS },
  };
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function showScreen(screenName) {
  const screens = document.querySelectorAll('.screen');
  screens.forEach((screen) => {
    screen.classList.toggle('active', screen.id === screenName);
  });
}

function showError(message) {
  const errorBox = document.getElementById('loginError');
  if (errorBox) errorBox.textContent = message;
}

function clearError() {
  showError('');
}

function switchTab(tabName) {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });

  document.querySelectorAll('.tab-content').forEach((content) => {
    content.classList.toggle('active', content.id === `${tabName}Tab`);
  });
}

function getExamDurationMinutes() {
  const minutes = Number(state.settings?.examMinutes);
  return Number.isFinite(minutes) && minutes > 0 ? minutes : DEFAULT_SETTINGS.examMinutes;
}

function formatCountdown(timeMs) {
  const totalSeconds = Math.max(0, Math.ceil(timeMs / 1000));
  const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

function renderExamSettings() {
  const input = document.getElementById('examMinutesInput');
  if (input) input.value = String(getExamDurationMinutes());
}

function normalizeAnswer(value) {
  return String(value ?? '').trim().toLowerCase();
}

function getQuestionTypeLabel(type) {
  return type === 'essay' ? 'Tự luận' : 'Trắc nghiệm';
}

function updateQuestionTypeUI() {
  const questionType = document.getElementById('questionType')?.value || 'multiple-choice';
  const answerOptionGroup = document.getElementById('answerOptionGroup');
  const correctSelect = document.getElementById('correctAnswer');
  const correctText = document.getElementById('correctAnswerText');

  if (answerOptionGroup) {
    answerOptionGroup.classList.toggle('hidden', questionType === 'essay');
  }

  if (correctSelect) {
    correctSelect.classList.toggle('hidden', questionType === 'essay');
  }

  if (correctText) {
    correctText.classList.toggle('hidden', questionType !== 'essay');
  }

  if (questionType === 'essay') {
    if (correctText) correctText.required = true;
    if (correctSelect) correctSelect.required = false;
  } else {
    if (correctText) correctText.required = false;
    if (correctSelect) correctSelect.required = true;
  }
}

function renderQuiz() {
  const quizQuestions = document.getElementById('quizQuestions');
  const resultSummary = document.getElementById('resultSummary');
  const currentQuestion = getCurrentQuestion();

  if (!quizQuestions || !currentQuestion) return;

  const questionIndex = currentUser.currentQuestionIndex + 1;
  const answered = currentUser.answers?.[currentQuestion.id];
  const isCorrect = answered ? answered.isCorrect : null;
  const attemptsAllowed = getQuestionAttemptsAllowed(currentQuestion);
  const attemptsUsed = answered?.attempts?.length || (answered ? 1 : 0);
  const questionTypeLabel = getQuestionTypeLabel(currentQuestion.type);

  let questionBody = '';
  if (currentQuestion.type === 'essay') {
    const currentValue = answered ? answered.selectedAnswer : '';
    questionBody = `
      <div class="essay-answer-box">
        <textarea name="${currentQuestion.id}" rows="4" placeholder="Nhập câu trả lời của bạn..." ${answered?.isCorrect || attemptsUsed >= attemptsAllowed ? 'disabled' : ''}>${currentValue || ''}</textarea>
      </div>
    `;
  } else {
    questionBody = currentQuestion.options.map((option) => `
      <label class="option">
        <input type="radio" name="${currentQuestion.id}" value="${option}" ${answered && answered.selectedAnswer === option ? 'checked' : ''} ${answered?.isCorrect || attemptsUsed >= attemptsAllowed ? 'disabled' : ''} />
        <span>${option}</span>
      </label>
    `).join('');
  }

  const reviewBlock = answered
    ? `
      <div class="question-review ${isCorrect ? 'correct' : 'wrong'}">
        <strong>${isCorrect ? 'Đúng' : 'Sai'}</strong>
        <span>Lượt trả lời: ${attemptsUsed}/${attemptsAllowed}${!isCorrect && attemptsUsed < attemptsAllowed ? ' - Bạn còn lượt trả lời' : ''}</span>
      </div>
    `
    : '';

  quizQuestions.innerHTML = `
    <div class="question-item" data-question-id="${currentQuestion.id}">
      <div class="question-meta">
        <h3>Câu hỏi ${questionIndex}/${state.questions.length}: ${currentQuestion.text}</h3>
        <span class="question-tag">${questionTypeLabel}</span>
      </div>
      <div class="answers">
        ${questionBody}
      </div>
      ${reviewBlock}
    </div>
  `;

  if (resultSummary) {
    resultSummary.classList.add('hidden');
    resultSummary.innerHTML = '';
  }

  const submitBtn = document.getElementById('submitQuizBtn');
  if (submitBtn) {
    submitBtn.disabled = false;
    submitBtn.textContent = answered && (answered.isCorrect || attemptsUsed >= attemptsAllowed)
      ? (currentUser.currentQuestionIndex < state.questions.length - 1 ? 'Câu tiếp theo' : 'Xem kết quả cuối')
      : 'Nộp câu hỏi';
  }

  const restartBtn = document.getElementById('restartQuizBtn');
  if (restartBtn) {
    restartBtn.classList.toggle('hidden', !currentUser.submitted);
  }

  const timerEl = document.getElementById('quizTimer');
  if (timerEl) {
    const remaining = examDeadline ? examDeadline - Date.now() : getExamDurationMinutes() * 60 * 1000;
    timerEl.textContent = formatCountdown(remaining);
  }
}

function startQuizTimer() {
  stopQuizTimer();
  examDeadline = Date.now() + getExamDurationMinutes() * 60 * 1000;
  updateQuizTimer();
  quizTimerInterval = setInterval(updateQuizTimer, 1000);
}

function stopQuizTimer() {
  if (quizTimerInterval) {
    clearInterval(quizTimerInterval);
    quizTimerInterval = null;
  }
  examDeadline = null;
}

function updateQuizTimer() {
  if (!currentUser || currentUser.role !== 'user' || !examDeadline) return;

  const remaining = examDeadline - Date.now();
  const timerEl = document.getElementById('quizTimer');
  if (!timerEl) return;

  if (remaining <= 0) {
    timerEl.textContent = '00:00';
    stopQuizTimer();
    submitQuiz(true);
    return;
  }

  timerEl.textContent = formatCountdown(remaining);
}

function getCurrentQuestion() {
  if (!currentUser || !state.questions.length) return null;
  return state.questions[currentUser.currentQuestionIndex] || null;
}

function buildCurrentQuestionAnswer() {
  const question = getCurrentQuestion();
  if (!question) return null;

  const isEssay = question.type === 'essay';
  const selected = isEssay
    ? document.querySelector(`textarea[name="${question.id}"]`)
    : document.querySelector(`input[name="${question.id}"]:checked`);

  if (!selected) return null;

  const selectedValue = String(selected.value).trim();
  if (!selectedValue) return null;

  const isCorrect = isEssay
    ? normalizeAnswer(selectedValue) === normalizeAnswer(question.correct)
    : selectedValue === question.correct;

  return {
    questionId: question.id,
    selectedAnswer: selectedValue,
    isCorrect,
  };
}

function getSelectedAnswers() {
  return Object.values(currentUser.answers || {});
}

function renderResultSummary(answers, correctCount, total, percent, forced) {
  const resultSummary = document.getElementById('resultSummary');
  if (!resultSummary) return;

  const answerMap = answers.reduce((map, answer) => {
    map[answer.questionId] = answer;
    return map;
  }, {});

  const rows = state.questions
    .map((question) => {
      const selected = answerMap[question.id]?.selectedAnswer ?? 'Không trả lời';
      const isCorrect = answerMap[question.id]?.isCorrect ?? false;
      const statusLabel = isCorrect ? 'Đúng' : 'Sai';
      const statusClass = isCorrect ? 'correct' : 'wrong';

      return `
        <div class="result-row">
          <div>${question.text}</div>
          <div>${selected}</div>
          <div class="result-status ${statusClass}">${statusLabel}</div>
        </div>
      `;
    })
    .join('');

  resultSummary.innerHTML = `
    <div class="result-header">
      <div>
        <p class="eyebrow">Kết quả</p>
        <h3>${forced ? 'Hết thời gian' : 'Đã hoàn thành bài'}</h3>
      </div>
      <div class="score-badge">${correctCount}/${total} đúng</div>
    </div>
    <div class="result-stats">
      <span>Đúng: ${correctCount}</span>
      <span>Sai: ${total - correctCount}</span>
      <span>Điểm: ${percent}%</span>
    </div>
    <div class="result-list">${rows}</div>
  `;

  resultSummary.classList.remove('hidden');
}

function finalizeExam(forced = false) {
  if (!currentUser || currentUser.role !== 'user' || currentUser.submitted) {
    return;
  }

  const answers = state.questions.map((question) => {
    const saved = currentUser.answers?.[question.id];
    if (saved) return { ...saved, attempts: saved.attempts || [saved] };
    return {
      questionId: question.id,
      selectedAnswer: 'Không trả lời',
      isCorrect: false,
    };
  });

  const total = state.questions.length;
  const correctCount = answers.filter((answer) => answer.isCorrect).length;
  const percent = total ? Math.round((correctCount / total) * 100) : 0;

  const attempt = {
    user: currentUser.username,
    createdAt: new Date().toISOString(),
    total,
    correctCount,
    percent,
    answers,
    forced,
    examMinutes: getExamDurationMinutes(),
  };

  state.attempts.push(attempt);
  saveState();

  currentUser.submitted = true;
  stopQuizTimer();

  const quizQuestions = document.getElementById('quizQuestions');
  if (quizQuestions) {
    quizQuestions.innerHTML = '';
  }

  const submitBtn = document.getElementById('submitQuizBtn');
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Đã nộp bài';
  }

  const restartBtn = document.getElementById('restartQuizBtn');
  if (restartBtn) {
    restartBtn.classList.remove('hidden');
  }

  renderResultSummary(answers, correctCount, total, percent, forced);
  renderDashboard();

  if (forced) {
    alert(`Hết thời gian! Kết quả: ${correctCount}/${total} đúng (${percent}%).`);
  } else {
    alert(`Bạn đã hoàn thành bài. Kết quả: ${correctCount}/${total} đúng (${percent}%).`);
  }
}

function submitQuiz(forced = false) {
  if (!currentUser || currentUser.role !== 'user') return;

  if (forced) {
    finalizeExam(true);
    return;
  }

  const currentQuestion = getCurrentQuestion();
  if (!currentQuestion) return;

  const savedAnswer = currentUser.answers?.[currentQuestion.id];
  const attemptsUsed = savedAnswer?.attempts?.length || 0;
  const attemptsAllowed = getQuestionAttemptsAllowed(currentQuestion);

  if (savedAnswer && (savedAnswer.isCorrect || attemptsUsed >= attemptsAllowed)) {
    if (currentUser.currentQuestionIndex < state.questions.length - 1) {
      currentUser.currentQuestionIndex += 1;
      renderQuiz();
      return;
    }

    finalizeExam(false);
    return;
  }

  const answer = buildCurrentQuestionAnswer();
  if (!answer) {
    alert('Bạn cần trả lời câu hỏi hiện tại trước khi nộp.');
    return;
  }

  currentUser.answers = currentUser.answers || {};
  const attempts = savedAnswer?.attempts || [];
  attempts.push(answer);
  currentUser.answers[currentQuestion.id] = { ...answer, attempts };

  if (!answer.isCorrect && attempts.length < attemptsAllowed) {
    saveState();
    renderQuiz();
    return;
  }

  if (currentUser.currentQuestionIndex >= state.questions.length - 1) {
    finalizeExam(false);
    return;
  }

  renderQuiz();
}

function calculateOverallStats() {
  if (state.attempts.length === 0) {
    return {
      totalAttempts: 0,
      correctPercent: 0,
      wrongPercent: 0,
      questionStats: state.questions.map((question) => ({
        ...question,
        correct: 0,
        wrong: 0,
        total: 0,
      })),
    };
  }

  const questionStats = state.questions.map((question) => ({
    ...question,
    correct: 0,
    wrong: 0,
    total: 0,
  }));

  let totalCorrect = 0;
  let totalWrong = 0;

  state.attempts.forEach((attempt) => {
    attempt.answers.forEach((answer) => {
      const question = questionStats.find((item) => item.id === answer.questionId);
      if (!question) return;

      const answers = answer.attempts || [answer];
      answers.forEach((submittedAnswer) => {
        question.total += 1;
        if (submittedAnswer.isCorrect) {
          question.correct += 1;
          totalCorrect += 1;
        } else {
          question.wrong += 1;
          totalWrong += 1;
        }
      });
    });
  });

  const totalAnswerCount = totalCorrect + totalWrong;

  return {
    totalAttempts: state.attempts.length,
    correctPercent: totalAnswerCount ? Math.round((totalCorrect / totalAnswerCount) * 100) : 0,
    wrongPercent: totalAnswerCount ? Math.round((totalWrong / totalAnswerCount) * 100) : 0,
    questionStats,
  };
}

function renderAttemptHistory() {
  const container = document.getElementById('attemptHistory');
  if (!container) return;

  if (!state.attempts.length) {
    container.innerHTML = '<p class="empty-state">Chưa có lịch sử làm bài nào.</p>';
    return;
  }

  container.innerHTML = [...state.attempts]
    .reverse()
    .map((attempt) => {
      const answerRows = state.questions
        .map((question) => {
          const answer = attempt.answers.find((item) => item.questionId === question.id);
          const selected = answer?.attempts?.map((item) => item.selectedAnswer).join(' -> ') ?? answer?.selectedAnswer ?? 'Không trả lời';
          const status = answer?.isCorrect ? 'Đúng' : 'Sai';
          const statusClass = answer?.isCorrect ? 'correct' : 'wrong';

          return `
            <div class="history-answer-row">
              <div>${question.text}</div>
              <div>${selected}${answer?.attempts ? ` (${answer.attempts.length} lượt)` : ''}</div>
              <div class="result-status ${statusClass}">${status}</div>
            </div>
          `;
        })
        .join('');

      return `
        <div class="history-attempt">
          <div class="history-header">
            <div>
              <strong>${attempt.user}</strong>
              <small>${new Date(attempt.createdAt).toLocaleString('vi-VN')}</small>
            </div>
            <span class="score-badge">${attempt.correctCount}/${attempt.total} đúng (${attempt.percent}%)</span>
          </div>
          <div class="history-answer-list">${answerRows}</div>
        </div>
      `;
    })
    .join('');
}

function renderDashboard() {
  renderExamSettings();

  const stats = calculateOverallStats();
  const totalAttempts = document.getElementById('totalAttempts');
  const correctPercent = document.getElementById('correctPercent');
  const wrongPercent = document.getElementById('wrongPercent');

  if (totalAttempts) totalAttempts.textContent = String(stats.totalAttempts);
  if (correctPercent) correctPercent.textContent = `${stats.correctPercent}%`;
  if (wrongPercent) wrongPercent.textContent = `${stats.wrongPercent}%`;

  renderAttemptHistory();

  const questionSummary = document.getElementById('questionSummary');
  if (!questionSummary) return;

  questionSummary.innerHTML = `
    <div class="summary-row header">
      <div>Câu hỏi</div>
      <div>Số lượt tối đa</div>
      <div>Đúng</div>
      <div>Sai</div>
      <div>Phần trăm</div>
    </div>
    ${stats.questionStats
      .map((question) => {
        const correctPercent = question.total ? Math.round((question.correct / question.total) * 100) : 0;
        const wrongPercent = question.total ? Math.round((question.wrong / question.total) * 100) : 0;

        return `
          <div class="summary-row">
            <div>${question.text}</div>
            <div>${getQuestionAttemptsAllowed(question)}</div>
            <div>${question.correct}</div>
            <div>${question.wrong}</div>
            <div>
              <div class="bar-wrap">
                <span class="bar" style="width: ${correctPercent}%"></span>
              </div>
              <small>${correctPercent}% đúng / ${wrongPercent}% sai</small>
            </div>
          </div>
        `;
      })
      .join('')}
  `;
}

function renderQuestionsList() {
  const questionsList = document.getElementById('questionsList');
  if (!questionsList) return;

  questionsList.innerHTML = state.questions
    .map(
      (question) => `
        <div class="question-row">
          <div class="question-row-info">
            <h4>${question.text}</h4>
            <p>${getQuestionTypeLabel(question.type)} | ${getQuestionAttemptsAllowed(question)} lượt/câu | ${question.type === 'essay' ? 'Đáp án đúng: ' + question.correct : question.options.length + ' đáp án | Đáp án đúng: ' + question.correct}</p>
          </div>
          <div class="question-actions">
            <button class="secondary-btn" onclick="editQuestion('${question.id}')">Sửa</button>
            <button class="secondary-btn" style="color: var(--danger);" onclick="deleteQuestion('${question.id}')">Xóa</button>
          </div>
        </div>
      `,
    )
    .join('');
}

function openQuestionForm() {
  editingQuestionId = null;
  const formTitle = document.getElementById('formTitle');
  const questionForm = document.getElementById('questionForm');
  const answersList = document.getElementById('answersList');
  const correctAnswer = document.getElementById('correctAnswer');
  const correctText = document.getElementById('correctAnswerText');
  const questionType = document.getElementById('questionType');

  if (formTitle) formTitle.textContent = 'Thêm câu hỏi mới';
  if (questionForm) questionForm.reset();
  if (answersList) answersList.innerHTML = '';
  if (correctAnswer) correctAnswer.innerHTML = '<option value="">Chọn đáp án đúng</option>';
  if (correctText) correctText.value = '';
  if (questionType) questionType.value = 'multiple-choice';

  addAnswerInput();
  updateQuestionTypeUI();

  const container = document.getElementById('questionFormContainer');
  if (container) {
    container.classList.remove('hidden');
    container.classList.add('active');
  }
}

function closeQuestionForm() {
  const container = document.getElementById('questionFormContainer');
  if (container) {
    container.classList.remove('active');
    setTimeout(() => {
      container.classList.add('hidden');
    }, 300);
  }
}

function addAnswerInput(value = '') {
  const answersList = document.getElementById('answersList');
  if (!answersList) return;

  const wrapper = document.createElement('div');
  wrapper.className = 'answer-input-wrapper';
  wrapper.innerHTML = `
    <input type="text" placeholder="Nhập đáp án" value="${value}" class="answer-input" />
    <button type="button" class="remove-answer-btn" style="padding: 8px 12px; background: #fee; color: var(--danger); border: none; border-radius: 8px; cursor: pointer;">Xóa</button>
  `;

  wrapper.querySelector('.remove-answer-btn').addEventListener('click', () => {
    wrapper.remove();
    updateCorrectAnswerSelect();
  });

  wrapper.querySelector('.answer-input').addEventListener('change', updateCorrectAnswerSelect);

  answersList.appendChild(wrapper);
}

function updateCorrectAnswerSelect() {
  const answers = Array.from(document.querySelectorAll('.answer-input'))
    .map((input) => input.value.trim())
    .filter(Boolean);

  const correctSelect = document.getElementById('correctAnswer');
  if (!correctSelect) return;

  const currentValue = correctSelect.value;
  correctSelect.innerHTML = '<option value="">Chọn đáp án đúng</option>';

  answers.forEach((answer) => {
    const option = document.createElement('option');
    option.value = answer;
    option.textContent = answer;
    correctSelect.appendChild(option);
  });

  if (answers.includes(currentValue)) {
    correctSelect.value = currentValue;
  }
}

function editQuestion(questionId) {
  const question = state.questions.find((q) => q.id === questionId);
  if (!question) return;

  editingQuestionId = questionId;
  const formTitle = document.getElementById('formTitle');
  const questionText = document.getElementById('questionText');
  const attemptsAllowedInput = document.getElementById('attemptsAllowed');
  const answersList = document.getElementById('answersList');
  const correctAnswer = document.getElementById('correctAnswer');
  const correctText = document.getElementById('correctAnswerText');
  const questionType = document.getElementById('questionType');

  if (formTitle) formTitle.textContent = 'Sửa câu hỏi';
  if (questionText) questionText.value = question.text;
  if (attemptsAllowedInput) attemptsAllowedInput.value = String(getQuestionAttemptsAllowed(question));
  if (answersList) answersList.innerHTML = '';
  if (questionType) questionType.value = question.type || 'multiple-choice';

  if (question.type === 'essay') {
    if (correctText) correctText.value = question.correct || '';
    if (correctAnswer) correctAnswer.innerHTML = '<option value="">Chọn đáp án đúng</option>';
  } else {
    question.options.forEach((option) => addAnswerInput(option));
    updateCorrectAnswerSelect();
    if (correctAnswer) {
      correctAnswer.value = question.correct;
    }
  }

  updateQuestionTypeUI();

  const container = document.getElementById('questionFormContainer');
  if (container) {
    container.classList.remove('hidden');
    container.classList.add('active');
  }
}

function deleteQuestion(questionId) {
  if (!confirm('Bạn chắc chắn muốn xóa câu hỏi này?')) return;

  const index = state.questions.findIndex((q) => q.id === questionId);
  if (index > -1) {
    state.questions.splice(index, 1);
    saveState();
    renderQuestionsList();
    renderDashboard();
  }
}

function saveQuestion(event) {
  event.preventDefault();

  const type = document.getElementById('questionType')?.value || 'multiple-choice';
  const text = document.getElementById('questionText')?.value.trim();
  const attemptsAllowed = Number(document.getElementById('attemptsAllowed')?.value);
  const options = Array.from(document.querySelectorAll('.answer-input'))
    .map((input) => input.value.trim())
    .filter(Boolean);
  const correctSelect = document.getElementById('correctAnswer')?.value;
  const correctText = document.getElementById('correctAnswerText')?.value.trim();
  const correct = type === 'essay' ? correctText : correctSelect;

  if (!text || !correct || !Number.isInteger(attemptsAllowed) || attemptsAllowed < 1 || attemptsAllowed > 20) {
    alert(type === 'essay'
      ? 'Vui lòng nhập đầy đủ nội dung câu hỏi và đáp án đúng.'
      : 'Vui lòng điền đầy đủ thông tin câu hỏi (tối thiểu 2 đáp án)');
    return;
  }

  if (type === 'multiple-choice' && options.length < 2) {
    alert('Câu hỏi trắc nghiệm cần tối thiểu 2 đáp án.');
    return;
  }

  const finalQuestion = {
    id: editingQuestionId || `q${Date.now()}`,
    type,
    text,
    options: type === 'multiple-choice' ? options : [],
    correct,
    attemptsAllowed,
  };

  if (editingQuestionId) {
    const questionIndex = state.questions.findIndex((q) => q.id === editingQuestionId);
    if (questionIndex >= 0) {
      state.questions[questionIndex] = finalQuestion;
    }
  } else {
    state.questions.push(finalQuestion);
  }

  saveState();
  closeQuestionForm();
  renderQuestionsList();
  renderDashboard();
}

function renderAccountsList() {
  const accountsList = document.getElementById('accountsList');
  if (!accountsList) return;

  accountsList.innerHTML = Object.entries(state.accounts)
    .map(
      ([username, account]) => `
        <div class="account-row">
          <div class="account-row-info">
            <h4>${username}</h4>
            <p>Vai trò: ${account.role === 'admin' ? 'Quản trị viên' : 'Người dùng thường'}</p>
          </div>
          <div class="account-actions">
            <button class="secondary-btn" onclick="editAccount('${username}')">Sửa</button>
            <button class="secondary-btn" style="color: var(--danger);" onclick="deleteAccount('${username}')">Xóa</button>
          </div>
        </div>
      `,
    )
    .join('');
}

function openAccountForm() {
  const accountForm = document.getElementById('accountForm');
  const newRole = document.getElementById('newRole');
  const container = document.getElementById('accountFormContainer');

  if (accountForm) accountForm.reset();
  if (newRole) newRole.value = 'user';
  if (container) {
    container.classList.remove('hidden');
    container.classList.add('active');
  }
}

function closeAccountForm() {
  const container = document.getElementById('accountFormContainer');
  const usernameInput = document.getElementById('newUsername');
  const submitBtn = document.getElementById('accountForm')?.querySelector('button[type="submit"]');

  if (container) {
    container.classList.remove('active');
    setTimeout(() => {
      container.classList.add('hidden');
    }, 300);
  }

  if (usernameInput) usernameInput.disabled = false;
  if (submitBtn) submitBtn.textContent = 'Tạo tài khoản';
}

function saveAccount(event) {
  event.preventDefault();

  const usernameInput = document.getElementById('newUsername');
  const passwordInput = document.getElementById('newPassword');
  const roleSelect = document.getElementById('newRole');

  const username = usernameInput?.value.trim();
  const password = passwordInput?.value.trim();
  const role = roleSelect?.value;
  const isEditing = usernameInput?.disabled;

  if (!username || !password) {
    alert('Vui lòng điền tên đăng nhập và mật khẩu');
    return;
  }

  if (!isEditing && Object.prototype.hasOwnProperty.call(state.accounts, username)) {
    alert('Tên đăng nhập đã tồn tại');
    return;
  }

  state.accounts[username] = { password, role };
  saveState();
  closeAccountForm();
  renderAccountsList();
}

function editAccount(username) {
  const account = state.accounts[username];
  if (!account) return;

  const newUsername = document.getElementById('newUsername');
  const newPassword = document.getElementById('newPassword');
  const newRole = document.getElementById('newRole');
  const form = document.getElementById('accountForm');
  const submitBtn = form?.querySelector('button[type="submit"]');

  if (newUsername) {
    newUsername.value = username;
    newUsername.disabled = true;
  }

  if (newPassword) newPassword.value = account.password;
  if (newRole) newRole.value = account.role;
  if (submitBtn) submitBtn.textContent = 'Cập nhật tài khoản';

  const container = document.getElementById('accountFormContainer');
  if (container) {
    container.classList.remove('hidden');
    container.classList.add('active');
  }
}

function deleteAccount(username) {
  if (currentUser && username === currentUser.username) {
    alert('Không thể xóa tài khoản hiện tại');
    return;
  }

  if (!confirm('Bạn chắc chắn muốn xóa tài khoản này?')) return;

  delete state.accounts[username];
  saveState();
  renderAccountsList();
}

function login(username, password) {
  const account = state.accounts[username];

  if (!account || account.password !== password) {
    showError('Tên đăng nhập hoặc mật khẩu không đúng.');
    return;
  }

  currentUser = {
    username,
    role: account.role,
    submitted: false,
    currentQuestionIndex: 0,
    answers: {},
  };
  clearError();

  if (currentUser.role === 'admin') {
    renderDashboard();
    renderQuestionsList();
    renderAccountsList();
    switchTab('stats');
    showScreen('dashboardScreen');
  } else {
    renderQuiz();
    startQuizTimer();
    showScreen('quizScreen');
  }

  document.getElementById('loginForm').reset();
}

function restartQuiz() {
  if (!currentUser || currentUser.role !== 'user') return;

  currentUser.submitted = false;
  currentUser.currentQuestionIndex = 0;
  currentUser.answers = {};

  const resultSummary = document.getElementById('resultSummary');
  if (resultSummary) {
    resultSummary.classList.add('hidden');
    resultSummary.innerHTML = '';
  }

  const restartBtn = document.getElementById('restartQuizBtn');
  if (restartBtn) {
    restartBtn.classList.add('hidden');
  }

  renderQuiz();
  startQuizTimer();
}

function resetStats() {
  if (!confirm('Bạn chắc chắn muốn reset toàn bộ thống kê làm bài?')) {
    return;
  }

  state.attempts = [];
  saveState();
  renderDashboard();
  alert('Đã reset toàn bộ thống kê làm bài.');
}

function logout() {
  stopQuizTimer();
  currentUser = null;
  editingQuestionId = null;
  showScreen('loginScreen');
  document.getElementById('loginForm').reset();
  clearError();

  const resultSummary = document.getElementById('resultSummary');
  if (resultSummary) {
    resultSummary.classList.add('hidden');
    resultSummary.innerHTML = '';
  }

  const restartBtn = document.getElementById('restartQuizBtn');
  if (restartBtn) {
    restartBtn.classList.add('hidden');
  }

  closeQuestionForm();
  closeAccountForm();
}

function saveExamSettings() {
  const input = document.getElementById('examMinutesInput');
  const minutes = Number(input?.value);

  if (!Number.isFinite(minutes) || minutes <= 0) {
    alert('Thời gian làm bài phải là số lớn hơn 0.');
    return;
  }

  state.settings.examMinutes = minutes;
  saveState();
  renderExamSettings();
  renderDashboard();
  alert(`Đã cập nhật thời gian làm bài thành ${minutes} phút.`);
}

document.getElementById('loginForm').addEventListener('submit', (event) => {
  event.preventDefault();
  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value.trim();
  login(username, password);
});

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

const addQuestionBtn = document.getElementById('addQuestionBtn');
const cancelQuestionBtn = document.getElementById('cancelQuestionBtn');
const addAnswerBtn = document.getElementById('addAnswerBtn');
const questionForm = document.getElementById('questionForm');
const questionTypeSelect = document.getElementById('questionType');
const formOverlay = document.getElementById('formOverlay');

if (addQuestionBtn) addQuestionBtn.addEventListener('click', openQuestionForm);
if (cancelQuestionBtn) cancelQuestionBtn.addEventListener('click', closeQuestionForm);
if (addAnswerBtn) addAnswerBtn.addEventListener('click', () => addAnswerInput());
if (questionForm) questionForm.addEventListener('submit', saveQuestion);
if (questionTypeSelect) questionTypeSelect.addEventListener('change', updateQuestionTypeUI);
if (formOverlay) formOverlay.addEventListener('click', closeQuestionForm);

const addAccountBtn = document.getElementById('addAccountBtn');
const cancelAccountBtn = document.getElementById('cancelAccountBtn');
const accountForm = document.getElementById('accountForm');
const accountFormOverlay = document.getElementById('accountFormOverlay');

if (addAccountBtn) addAccountBtn.addEventListener('click', openAccountForm);
if (cancelAccountBtn) cancelAccountBtn.addEventListener('click', closeAccountForm);
if (accountForm) accountForm.addEventListener('submit', saveAccount);
if (accountFormOverlay) accountFormOverlay.addEventListener('click', closeAccountForm);

const submitQuizBtn = document.getElementById('submitQuizBtn');
const restartQuizBtn = document.getElementById('restartQuizBtn');
const resetStatsBtn = document.getElementById('resetStatsBtn');
const logoutBtn = document.getElementById('logoutBtn');
const adminLogoutBtn = document.getElementById('adminLogoutBtn');
const saveExamSettingsBtn = document.getElementById('saveExamSettingsBtn');

if (submitQuizBtn) submitQuizBtn.addEventListener('click', () => submitQuiz(false));
if (restartQuizBtn) restartQuizBtn.addEventListener('click', restartQuiz);
if (resetStatsBtn) resetStatsBtn.addEventListener('click', resetStats);
if (logoutBtn) logoutBtn.addEventListener('click', logout);
if (adminLogoutBtn) adminLogoutBtn.addEventListener('click', logout);
if (saveExamSettingsBtn) saveExamSettingsBtn.addEventListener('click', saveExamSettings);

showScreen('loginScreen');
renderExamSettings();
renderDashboard();
