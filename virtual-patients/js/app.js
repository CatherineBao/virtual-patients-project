/**
 * app.js
 * ──────────────────────────────────────────────────────────────
 * Main application entry point.
 * Orchestrates patient.js, feedback.js, ui.js, auth.js, logger.js
 * ──────────────────────────────────────────────────────────────
 */

const conversationHistory = [
  {
    role: 'assistant',
    content: "Hi. I've never really done anything like this before... talking online, I mean. I just felt like I needed to talk to someone. I'm not totally sure where to start.",
  },
];

let messageCount    = 0;
let lastPatientMsg  = conversationHistory[0].content;

async function sendMessage() {
  const text = getInputValue();
  if (!text) return;

  appendMessage('trainee', text);
  conversationHistory.push({ role: 'user', content: text });
  clearInput();
  messageCount++;

  showTypingIndicator();

  // Inject current behavior directives before Sam responds
  const patientReply = await getPatientResponse(text, conversationHistory);

  // Hide hints while Sam is responding / after she replies
  const hintBlock = document.getElementById('hintBlock');
  if (hintBlock) hintBlock.style.display = 'none';

  // If this was Sam's disclosure turn, mark it so it doesn't repeat
  if (
    typeof behaviorState !== 'undefined' &&
    behaviorState.disclosingReached &&
    !behaviorState.suicidalDisclosureMade
  ) {
    markSuicidalDisclosureMade();
  }

  hideTypingIndicator();
  appendMessage('patient', patientReply);
  conversationHistory.push({ role: 'assistant', content: patientReply });

  const capturedPatientMsg = lastPatientMsg;
  const capturedTraineeMsg = text;
  evaluateAllConstructs(text, capturedPatientMsg, conversationHistory).then(result => {
    recordTurnResult(result);
    renderLiveFeedback(result);
    logTurn(text, patientReply, result);

    // Update behavioral state with weighted empathy score (0–12)
    const rawEmpathy = result?.trainee?.empathy?.details
      ? (result.trainee.empathy.details.emotionalReactions?.score  ?? 0) * 1 +
        (result.trainee.empathy.details.interpretations?.score     ?? 0) * 1 +
        (result.trainee.empathy.details.reflectiveListening?.score ?? 0) * 1 +
        (result.trainee.empathy.details.explorations?.score        ?? 0) * 3
      : 0;
    recordEmpathyScore(rawEmpathy);

    // Show hint
    lastTraineeMsg = capturedTraineeMsg;
    showHintBlock();
  });

  lastPatientMsg = patientReply;
}

function endSession() {
  renderSessionSummary();
  saveSessionToFirestore(true);
}

document.addEventListener('DOMContentLoaded', () => {
  initAuth();
});
