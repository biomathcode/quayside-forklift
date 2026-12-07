export const deckHeight = 16.13;
export const spawn = [-15, deckHeight, 11.8];

export const stations = {
  ppe: { x: -15, z: 8.5, name: 'PPE station', color: '#80efd4', label: 'PPE' },
  induction: { x: -9, z: 8.5, name: 'Induction board', color: '#80efd4', label: 'INDUCTION' },
  cargo: { x: 0, z: 8.5, name: 'Cargo barrier', color: '#ffc079', label: 'LIFT ZONE' },
  radio: { x: 7, z: 8.5, name: 'Deck radio', color: '#ffc079', label: 'RADIO' },
  permit: { x: 14, z: 8.5, name: 'Permit desk', color: '#9ebaff', label: 'PERMIT' },
  isolation: { x: 14, z: 12, name: 'Isolation panel', color: '#9ebaff', label: 'ISOLATION' },
  alarm: { x: -3, z: 12.7, name: 'Alarm repeater', color: '#ff998d', label: 'ALARM' },
  muster: { x: -15, z: 15.8, name: 'Muster A', color: '#ff998d', label: 'MUSTER A' },
};

export const scenarios = [
  {
    name: 'Deck induction', category: 'ORIENTATION', icon: 'shield', color: '#80efd4',
    description: 'Check your PPE and locate the designated muster point before starting work.',
    steps: [
      {
        station: 'ppe', task: 'Check in at the PPE station',
        question: 'You are about to step onto the work deck. What do you check?',
        choices: ['Check the task and area PPE requirements', 'Use the same kit for every task', 'Wait until the job begins'],
        answer: 0, feedback: 'Use the PPE specified for the job and confirm its condition and fit.',
      },
      {
        station: 'induction', task: 'Review the induction board',
        question: 'Which information should you confirm during the rig induction?',
        choices: ['Only the shift start time', 'Local alarms, routes and your muster point', 'Only where your tools are stored'],
        answer: 1, feedback: 'Know the local alarm signals, designated routes and your assigned muster station.',
      },
    ],
  },
  {
    name: 'Dropped objects', category: 'HAZARD RECOGNITION', icon: 'hazard', color: '#ffc079',
    description: 'Spot an unsecured object and report it from outside the lift exclusion zone.',
    steps: [
      {
        station: 'cargo', task: 'Inspect the cargo barrier',
        question: 'An unsecured item is visible above the barricaded lift area. What do you do?',
        choices: ['Step inside for a better look', 'Stand beneath it and warn the operator', 'Stay clear and call for work to stop'],
        answer: 2, feedback: 'Stay outside the exclusion zone and report the hazard before work continues.',
      },
      {
        station: 'radio', task: 'Report the hazard by radio',
        question: 'Which report gives the deck team enough information to respond?',
        choices: ['Location, what you saw and who may be exposed', 'Just say that something looks wrong', 'Wait until the end of the shift'],
        answer: 0, feedback: 'Give a clear location, describe the hazard and identify anyone who could be exposed.',
      },
    ],
  },
  {
    name: 'Permit to work', category: 'WORK CONTROL', icon: 'permit', color: '#9ebaff',
    description: 'Review a pump maintenance permit and respond to a missing isolation sign-off.',
    steps: [
      {
        station: 'permit', task: 'Review the maintenance permit',
        question: 'The job location on the permit differs from the equipment tag. What do you do?',
        choices: ['Update it yourself and start', 'Stop and resolve the mismatch with the issuer', 'Proceed if the equipment looks similar'],
        answer: 1, feedback: 'The authorized scope and equipment must match the job before the team starts.',
      },
      {
        station: 'isolation', task: 'Check the isolation record',
        question: 'The isolation record lacks verification. What is your next action?',
        choices: ['Ask a coworker to watch the controls', 'Start the inspection without tools', 'Hold the job and contact the authorized team'],
        answer: 2, feedback: 'Keep the job on hold until the authorized team verifies the isolation under site procedures.',
      },
    ],
  },
  {
    name: 'Emergency muster', category: 'EMERGENCY RESPONSE', icon: 'muster', color: '#ff998d',
    description: 'Respond to a drill alarm, follow the marked route and check in at Muster A.',
    steps: [
      {
        station: 'alarm', task: 'Read the drill alarm message',
        question: 'The drill message directs personnel to Muster A. How do you respond?',
        choices: ['Take the marked route to your assigned muster point', 'Retrieve personal items before leaving', 'Take a shortcut through the lift zone'],
        answer: 0, feedback: 'Follow the designated safe route and the instructions in the drill announcement.',
      },
      {
        station: 'muster', task: 'Check in at Muster A',
        question: 'What should you do when you reach the muster station?',
        choices: ['Return for anyone you cannot see', 'Check in and report anyone unaccounted for', 'Leave after another person checks in'],
        answer: 1, feedback: 'Check in with the muster lead, report concerns and remain available for instructions.',
      },
    ],
  },
];

export function createTraining() {
  let index = 0;
  let stepIndex = 0;
  let mistakes = 0;
  let completed = new Set();
  let mode = 'overview';
  let feedback = null;
  let startedAt = 0;
  let seconds = 0;
  return {
    get state() {
      const scenario = scenarios[index];
      return { mode, index, scenario, stepIndex, step: scenario.steps[stepIndex], feedback, mistakes, completed, seconds };
    },
    start(scenarioIndex, now) {
      if (!scenarios[scenarioIndex]) return;
      index = scenarioIndex;
      stepIndex = mistakes = seconds = 0;
      feedback = null;
      startedAt = now;
      mode = 'walk';
    },
    exit() { mode = 'overview'; },
    inspect(distance) {
      if (mode === 'walk' && distance <= 2.35) mode = 'question';
    },
    answer(choice) {
      if (mode !== 'question' || feedback?.correct) return;
      const step = scenarios[index].steps[stepIndex];
      const correct = choice === step.answer;
      if (!correct) mistakes++;
      feedback = { correct, choice, text: correct ? step.feedback : 'Try again. Consider what keeps the crew safe before work continues.' };
    },
    next(now) {
      if (mode !== 'question' || !feedback?.correct) return;
      feedback = null;
      if (stepIndex + 1 < scenarios[index].steps.length) {
        stepIndex++;
        mode = 'walk';
      } else {
        mode = 'result';
        completed.add(index);
        seconds = Math.floor((now - startedAt) / 1000);
      }
    },
  };
}
