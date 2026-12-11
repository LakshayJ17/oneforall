export default {
  'round-robin-scheduler': {
    "title": "Round Robin Tournament Schedule Generator",
    "desc": "Generate rounds for singles or fixed teams with automatic byes and a downloadable CSV schedule.",
    "h1": "Round Robin Tournament Schedule Generator",
    "intro": "Generate rounds for singles or fixed teams with automatic byes and a downloadable CSV schedule.",
    "steps": [
      "Enter one player or fixed team per line.",
      "Choose whether to play opponents once or twice.",
      "Generate the schedule and download the fixtures."
    ],
    "about": [
      "Each pair meets once in a single cycle. An odd number of entrants gives one entrant a bye each round."
    ],
    "faq": [
      [
        "Does every player have to sign up?",
        "No. The organizer can create the entire schedule by entering names on one device."
      ]
    ]
  },
  'barbell-plate-calculator': {
    "title": "Barbell Plate Calculator with Available Pairs",
    "desc": "Work out which plates fit on each side of a bar using your target weight and available equipment.",
    "h1": "Barbell Plate Calculator with Available Pairs",
    "intro": "Work out which plates fit on each side of a bar using your target weight and available equipment.",
    "steps": [
      "Choose a kilogram or pound plate set.",
      "Enter the actual weight of the bar and the target total.",
      "Set the number of available pairs for each size and read the load per side."
    ],
    "about": [
      "The result includes the bar and both sides. The calculator uses the fewest pairs for the load it finds."
    ],
    "faq": [
      [
        "What if the exact weight is impossible?",
        "The calculator shows the heaviest achievable total below the target. A target lighter than the empty bar is flagged."
      ]
    ]
  },
  'workout-log': {
    title: 'Workout Log for Sets, Reps and Weights',
    desc: 'Keep a dated strength training log and download your exercise history as CSV.',
    h1: 'Record a workout',
    intro: 'Keep exercises and their sets together by workout date. Leave the weight empty for bodyweight exercises.',
    steps: ['Choose the workout date and enter an exercise.', 'Enter sets, reps and optionally the weight and unit.', 'Save the exercise. Review the history or download it as a CSV file.'],
    about: ['Each entry records a group of sets with the same reps and load. Add separate entries if either changes.'],
    faq: [['Where is the workout history saved?', 'The history stays in this browser on this device. Download the CSV to keep a separate copy.']],
  },
  'interval-timer': {
    title: 'Workout Interval Timer for Work and Rest Rounds',
    desc: 'Set work and rest durations, choose your round count and follow visual or audible interval changes.',
    h1: 'Time a circuit or interval session',
    intro: 'Set the rhythm of your session in seconds. The timer shows the current round, phase and time remaining.',
    steps: ['Choose work seconds, rest seconds and the number of rounds.', 'Select Start and follow the work and rest cues.', 'Pause to hold your place or reset to begin again.'],
    about: ['Rest periods occur between work rounds. The session finishes at the end of the final work round.'],
    faq: [['Can I use just the visual timer?', 'Yes. Clear the sound option and leave the timer page open to follow the countdown.']],
  },
  'running-pace-calculator': {
    title: 'Running Pace and Race Finish Time Calculator',
    desc: 'Calculate minutes per mile or kilometre from a timed run, or estimate a finish time at a chosen pace.',
    h1: 'Calculate pace or finish time',
    intro: 'Enter a run or walk distance and duration to see the average pace in both miles and kilometres.',
    steps: ['Choose Find pace or Find finish time.', 'Enter a distance or pick a race distance.', 'Enter the time or pace and read the estimate.'],
    about: ['Race estimates use a constant pace throughout the distance. A half marathon is 21.0975 km and a marathon is 42.195 km.'],
    faq: [['How do I enter an hour-long run?', 'Enter 1:00:00 or 60:00. Minutes and seconds use a colon between them.']],
  },
};
