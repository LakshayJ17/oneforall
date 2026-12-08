// Email Writer template library. Plain, hand-written templates: no AI.
// Each template: { id, group, name, kw, fields, labels?, sign?, noGreeting?, subjects(c), body(c) }
// fields: 'key' (needed) or 'key?' (optional: the sentence that uses it is left out when empty).
// c = { v(key), has(key), T(formal, neutral, friendly), L(text) (standard length only), list(key), an(word), cap(text), name }

export const GROUPS = ['Work', 'Leave & HR', 'Job search', 'Business & customers', 'School', 'Personal'];

/** Field definitions: label, example (also the placeholder), type. */
export const FIELDS = {
  recipient: { label: "Recipient's name", ex: 'Ms Patel' },
  topic: { label: 'Topic', ex: 'the Q3 budget review' },
  lastContact: { label: 'When you last spoke', ex: 'last Tuesday' },
  date: { label: 'Date', type: 'date' },
  duration: { label: 'How long', ex: '30 minutes' },
  location: { label: 'Location', ex: 'Room 4B or a video call' },
  project: { label: 'Project', ex: 'the website redesign' },
  done: { label: 'Completed (one per line)', type: 'area', ex: 'Finished the homepage design\nSet up analytics' },
  next: { label: 'Next steps (one per line)', type: 'area', ex: 'Build the pricing page\nUser testing next week' },
  blockers: { label: 'Blockers (one per line)', type: 'area', ex: 'Waiting for final copy from marketing' },
  task: { label: 'Task', ex: 'the quarterly report' },
  deadline: { label: 'Current deadline', type: 'date' },
  newDate: { label: 'New date you are asking for', type: 'date' },
  reason: { label: 'Reason', ex: 'an unexpected increase in client work' },
  colleague: { label: "Colleague's name", ex: 'Sam Lee' },
  colleagueRole: { label: 'Their role', ex: 'our Head of Data' },
  why: { label: 'Why they should connect', ex: 'you are both working on customer analytics' },
  startDate: { label: 'From', type: 'date' },
  endDate: { label: 'Until', type: 'date' },
  returnDate: { label: 'Back on', type: 'date' },
  contact: { label: 'Contact for urgent matters', ex: 'Priya Shah' },
  contactEmail: { label: 'Their email', ex: 'priya@example.com' },
  item: { label: 'What needs feedback', ex: 'the draft proposal' },
  by: { label: 'Reply needed by', type: 'date' },
  request: { label: 'What you are declining', ex: 'the invitation to speak at the conference' },
  alternative: { label: 'Alternative you can offer', ex: 'I would be happy to suggest a colleague who could help' },
  handover: { label: 'Cover arrangements', ex: 'Priya has agreed to cover my client calls' },
  cover: { label: 'Colleague covering for you', ex: 'Priya' },
  position: { label: 'Job title', ex: 'Marketing Coordinator' },
  company: { label: 'Company', ex: 'Northwind Ltd' },
  lastDay: { label: 'Last working day', type: 'date' },
  achievements: { label: 'Your main contributions (one per line)', type: 'area', ex: 'Led the launch of the new pricing page\nCut support response time by 30%' },
  amount: { label: 'Amount', ex: '$1,250' },
  source: { label: 'Where you saw the role', ex: 'LinkedIn' },
  experience: { label: 'Your key experience', ex: 'five years of experience in B2B marketing' },
  highlight: { label: 'Something you discussed', ex: 'the plans for the new mobile app' },
  salary: { label: 'Agreed salary', ex: '$70,000 a year' },
  jobLink: { label: 'Link to the job posting', ex: 'https://example.com/jobs/1234' },
  field: { label: 'Their area of work', ex: 'product design in fintech' },
  product: { label: 'Product or service', ex: 'the wireless headphones' },
  orderNumber: { label: 'Order number', ex: '10482' },
  issue: { label: 'What went wrong', ex: 'the left earbud stopped working after two weeks' },
  resolution: { label: 'What you would like', ex: 'a replacement or a full refund' },
  quantity: { label: 'Quantity', ex: '250 units' },
  invoice: { label: 'Invoice number', ex: 'INV-2041' },
  dueDate: { label: 'Due date', type: 'date' },
  yourCompany: { label: 'Your company', ex: 'Brightline Studio' },
  idea: { label: 'Partnership idea', ex: 'a joint webinar series for small business owners' },
  course: { label: 'Course', ex: 'Introduction to Economics (ECON 101)' },
  question: { label: 'Your question', type: 'area', ex: 'Will the midterm exam cover chapter 7?' },
  assignment: { label: 'Assignment', ex: 'the term paper' },
  program: { label: 'What it is for', ex: 'the MSc in Data Science at the University of Edinburgh' },
  deceased: { label: 'Who died', ex: 'your father' },
  achievement: { label: 'What you are congratulating', ex: 'your promotion to Head of Design' },
  event: { label: 'Event', ex: 'our summer garden party' },
  time: { label: 'Time', ex: '6:30 pm' },
  rsvp: { label: 'Reply by', type: 'date' },
  news: { label: 'Your news', ex: 'I have started my own consultancy' },
};

const W = 'Work'; const HR = 'Leave & HR'; const JOB = 'Job search'; const BIZ = 'Business & customers'; const SCH = 'School'; const PER = 'Personal';
const THANKS = (T) => T('Thank you for your time and consideration.', 'Thanks for your time.', 'Thanks so much!');

export const TEMPLATES = [
  /* ------------------------------ Work ------------------------------ */
  { id: 'follow-up', group: W, name: 'Follow-up', kw: 'follow up reminder nudge check in chase', fields: ['recipient', 'topic', 'lastContact?'],
    subjects: ({ v, T, cap }) => [`Following up: ${cap(v('topic'))}`, `Checking in on ${v('topic')}`, T(`Follow-up regarding ${v('topic')}`, `Quick follow-up on ${v('topic')}`, `Any update on ${v('topic')}?`)],
    body: ({ v, has, T, L }) => {
      const lc = has('lastContact') ? `, which we discussed ${v('lastContact')}` : '';
      return [T(`I am writing to follow up on ${v('topic')}${lc}.`, `I wanted to follow up on ${v('topic')}${lc}.`, `Just checking in on ${v('topic')}${lc}.`),
        L(T('I appreciate that you have many demands on your time, and I wanted to make sure this had not been overlooked.', "I know things get busy, so I wanted to make sure this didn't slip through the cracks.", "I know you've got a lot on, so no pressure - I just wanted to keep it on your radar.")),
        T('Could you please let me know if there are any updates, or whether you need any further information from me?', 'Could you let me know where things stand, or if you need anything else from me?', "Any news? Let me know if there's anything you need from my side."),
        L(T('Thank you for your time and attention.', 'Thanks in advance for your help.', 'Thanks so much!'))];
    } },
  { id: 'meeting-request', group: W, name: 'Meeting request', kw: 'meeting schedule call appointment invite', fields: ['recipient', 'topic', 'date?', 'duration?', 'location?'], labels: { date: 'Proposed date' },
    subjects: ({ v, T, cap }) => [`Meeting request: ${cap(v('topic'))}`, `Could we meet to discuss ${v('topic')}?`, T(`Request for a meeting regarding ${v('topic')}`, `Time to talk about ${v('topic')}?`, `Quick chat about ${v('topic')}?`)],
    body: ({ v, has, T, L }) => {
      const when = has('date') ? ` on ${v('date')}` : ''; const dur = has('duration') ? ` for ${v('duration')}` : '';
      return [T(`I would like to request a meeting to discuss ${v('topic')}.`, `I'd like to set up a meeting to talk about ${v('topic')}.`, `Do you have some time to chat about ${v('topic')}?`),
        L(T('I believe a short conversation would help us agree on the next steps and resolve any open questions.', 'I think a quick conversation would help us agree on next steps and sort out any open questions.', 'I think talking it through would be quicker than going back and forth over email.')),
        T(`Would you be available${dur}${when}? If that is not convenient, I would be happy to arrange a time that suits your schedule.`, `Would you be free${dur}${when}? If that doesn't work, just suggest a time that suits you.`, `Are you free${dur}${when}? If not, just let me know what works for you.`),
        has('location') ? T(`Proposed location: ${v('location')}.`, `Location: ${v('location')}.`, `Where: ${v('location')}.`) : null,
        L(T('I look forward to hearing from you.', 'Looking forward to hearing from you.', 'Let me know!'))];
    } },
  { id: 'status-update', group: W, name: 'Status update', kw: 'status update progress report weekly project', fields: ['recipient', 'project', 'done', 'next', 'blockers?'],
    subjects: ({ v, T, cap }) => [`Status update: ${cap(v('project'))}`, `${cap(v('project'))} - progress update`, T(`Progress report on ${v('project')}`, `Weekly update on ${v('project')}`, `Where we are with ${v('project')}`)],
    body: ({ v, has, T, L, list }) => [
      T(`Please find below the latest status update on ${v('project')}.`, `Here is the latest update on ${v('project')}.`, `Here's a quick update on ${v('project')}.`),
      `${T('Completed', 'Done so far', 'Done')}:\n${list('done')}`,
      `${T('Next steps', 'Next steps', 'Up next')}:\n${list('next')}`,
      has('blockers') ? `${T('Issues requiring attention', 'Blockers', 'Blockers')}:\n${list('blockers')}` : L(T('There are currently no issues requiring your attention.', 'There are no blockers at the moment.', 'No blockers right now.')),
      L(T('Please let me know if you have any questions or would like to discuss any of the above.', 'Let me know if you have any questions.', 'Shout if you have any questions!'))] },
  { id: 'deadline-extension', group: W, name: 'Deadline extension', kw: 'deadline extension more time postpone delay', fields: ['recipient', 'task', 'deadline', 'newDate', 'reason'],
    subjects: ({ v, T, cap }) => [`Request for extension: ${cap(v('task'))}`, `${cap(v('task'))} - new deadline request`, T(`Request to extend the deadline for ${v('task')}`, `Could we move the deadline for ${v('task')}?`, `Extra time for ${v('task')}?`)],
    body: ({ v, T, L }) => [
      T(`I am writing to request an extension to the deadline for ${v('task')}, which is currently due on ${v('deadline')}.`, `I'd like to ask for an extension on ${v('task')}, which is currently due on ${v('deadline')}.`, `Would it be possible to get a bit more time on ${v('task')}? It's currently due on ${v('deadline')}.`),
      T(`Unfortunately, due to ${v('reason')}, I will not be able to complete it to the required standard by that date.`, `Because of ${v('reason')}, I won't be able to finish it properly by then.`, `Because of ${v('reason')}, I'm not going to make it in time without cutting corners.`),
      T(`I would be grateful if the deadline could be extended to ${v('newDate')}.`, `Could we move the deadline to ${v('newDate')}?`, `Could we push it to ${v('newDate')}?`),
      L(T('I apologise for any inconvenience this may cause and will keep you informed of my progress in the meantime.', "Sorry for any inconvenience. I'll keep you posted on progress in the meantime.", "Sorry about this - I'll keep you updated as I go.")),
      L(T('Thank you for considering my request.', 'Thanks for understanding.', 'Thanks a lot!'))] },
  { id: 'introduce-colleague', group: W, name: 'Introduce a colleague', kw: 'introduction introduce connect colleague contact', fields: ['recipient', 'colleague', 'colleagueRole', 'why'],
    subjects: ({ v, T }) => [`Introduction: ${v('colleague')}`, `Introducing ${v('colleague')}`, T(`Introduction to ${v('colleague')}, ${v('colleagueRole')}`, `Connecting you with ${v('colleague')}`, 'You two should meet')],
    body: ({ v, T, L }) => [
      T(`I would like to introduce you to ${v('colleague')}, ${v('colleagueRole')}.`, `I'd like to introduce you to ${v('colleague')}, ${v('colleagueRole')}.`, `I wanted to introduce you to ${v('colleague')}, ${v('colleagueRole')}.`),
      T(`I believe it would be valuable for you to connect, as ${v('why')}.`, `I think you two should connect, as ${v('why')}.`, `I think you'd really get along - ${v('why')}.`),
      T(`${v('colleague')} has been copied on this email, so please feel free to continue the conversation directly.`, `I've copied ${v('colleague')} here so you can take it from here.`, `${v('colleague')} is copied in, so I'll let you two take it from here.`),
      L(T('I hope this introduction proves useful to you both.', 'Hope this is useful for you both.', 'Enjoy the chat!'))] },
  { id: 'out-of-office', group: W, name: 'Out-of-office reply', kw: 'out of office ooo auto reply vacation away autoreply', fields: ['startDate?', 'returnDate', 'contact?', 'contactEmail?'], noGreeting: true,
    subjects: ({ v, T }) => [`Out of office until ${v('returnDate')}`, `Away from the office - back on ${v('returnDate')}`, T('Automatic reply: out of office', 'Out of office', 'Away right now')],
    body: ({ v, has, T, L }) => {
      const since = has('startDate') ? ` from ${v('startDate')}` : ''; const ce = has('contactEmail') ? ` at ${v('contactEmail')}` : '';
      return [T(`Thank you for your email. I am out of the office${since} and will return on ${v('returnDate')}.`, `Thanks for your email. I'm out of the office${since} and will be back on ${v('returnDate')}.`, `Thanks for your message! I'm away${since} and back on ${v('returnDate')}.`),
        T('During this time I will have limited access to email, and I will respond to your message as soon as possible after my return.', "I'll have limited access to email and will reply when I'm back.", "I'll get back to you when I return."),
        has('contact') ? T(`For urgent matters, please contact ${v('contact')}${ce}.`, `If it's urgent, please contact ${v('contact')}${ce}.`, `If it can't wait, ${v('contact')}${ce} can help.`) : null,
        L(T('Thank you for your patience.', 'Thanks for your patience.', 'Thanks!'))];
    } },
  { id: 'request-feedback', group: W, name: 'Request feedback', kw: 'feedback review opinion comments input', fields: ['recipient', 'item', 'by?'],
    subjects: ({ v, T, cap }) => [`Feedback request: ${cap(v('item'))}`, `Your thoughts on ${v('item')}?`, T(`Request for your feedback on ${v('item')}`, `Could you review ${v('item')}?`, `Would love your take on ${v('item')}`)],
    body: ({ v, has, T, L }) => [
      T(`I would be grateful for your feedback on ${v('item')}.`, `I'd really value your feedback on ${v('item')}.`, `Could you take a look at ${v('item')} and tell me what you think?`),
      L(T('Your perspective would be very helpful in making sure it meets our objectives before it is finalised.', 'Your input would help me make sure it hits the mark before it is finalised.', 'An honest second opinion would really help before I finalise it.')),
      T('In particular, I would appreciate your views on what works well and what could be improved.', 'In particular, what works well and what could be better?', "Anything that works, anything that doesn't - all useful."),
      has('by') ? T(`If possible, I would appreciate your comments by ${v('by')}.`, `If you could send your comments by ${v('by')}, that would be great.`, `If you can get back to me by ${v('by')}, that'd be perfect.`) : null,
      L(THANKS(T))] },
  { id: 'decline-politely', group: W, name: 'Decline politely', kw: 'decline say no refuse turn down invitation request', fields: ['recipient', 'request', 'reason?', 'alternative?'], labels: { reason: 'Reason (optional)' },
    subjects: ({ v, T, cap }) => [cap(v('request')), 'Thank you for thinking of me', T(`Regarding ${v('request')}`, `About ${v('request')}`, `About ${v('request')}`)],
    body: ({ v, has, T, L }) => {
      const r = has('reason') ? `, as ${v('reason')}` : '';
      return [T(`Thank you for ${v('request')}. I truly appreciate you thinking of me.`, `Thank you for ${v('request')} - I really appreciate you thinking of me.`, `Thanks so much for ${v('request')}!`),
        T(`Unfortunately, I must decline on this occasion${r}.`, `Unfortunately, I'll have to say no this time${r}.`, `Sadly I can't make it work this time${r}.`),
        has('alternative') ? T(`However, ${v('alternative')}.`, `That said, ${v('alternative')}.`, `But ${v('alternative')}.`) : null,
        L(T('I hope we will have the opportunity to work together in the future.', 'I hope we can work together another time.', 'Hope we can make it happen another time!'))];
    } },

  /* ------------------------------ Leave & HR ------------------------------ */
  { id: 'sick-leave', group: HR, name: 'Sick leave', kw: 'sick leave ill unwell day off sick note', fields: ['recipient', 'date', 'returnDate?', 'handover?'], labels: { recipient: "Manager's name", date: 'First day off', returnDate: 'Expected back on' },
    subjects: ({ v, T }) => [`Sick leave on ${v('date')}`, `Unwell - unable to work on ${v('date')}`, T('Notification of sick leave', 'Out sick', 'Out sick')],
    body: ({ v, has, T, L }) => [
      T(`I am writing to let you know that I am unwell and will not be able to work on ${v('date')}.`, `I'm not feeling well and won't be able to work on ${v('date')}.`, `I'm afraid I'm sick and won't be in on ${v('date')}.`),
      has('returnDate') ? T(`I expect to return on ${v('returnDate')}, and I will let you know if this changes.`, `I expect to be back on ${v('returnDate')} and will keep you posted.`, `I'm hoping to be back on ${v('returnDate')} - I'll let you know.`) : T('I will keep you informed about when I expect to return.', "I'll keep you posted on when I expect to be back.", "I'll let you know when I'm feeling better."),
      has('handover') ? T(`In the meantime, ${v('handover')}.`, `In the meantime, ${v('handover')}.`, `Meanwhile, ${v('handover')}.`) : null,
      L(T('I will check email when I can for anything urgent. Thank you for your understanding.', "I'll check email occasionally for anything urgent. Thanks for understanding.", "I'll keep an eye on email for anything urgent. Thanks for understanding!"))] },
  { id: 'vacation-request', group: HR, name: 'Vacation / leave request', kw: 'vacation holiday annual leave time off pto request', fields: ['recipient', 'startDate', 'endDate', 'cover?'], labels: { recipient: "Manager's name" },
    subjects: ({ v, T }) => [`Leave request: ${v('startDate')} to ${v('endDate')}`, `Vacation request - ${v('startDate')} to ${v('endDate')}`, T('Request for annual leave', 'Time off request', 'Time off request')],
    body: ({ v, has, T, L }) => [
      T(`I would like to request annual leave from ${v('startDate')} to ${v('endDate')}, inclusive.`, `I'd like to request time off from ${v('startDate')} to ${v('endDate')}.`, `I'd love to take some time off from ${v('startDate')} to ${v('endDate')}.`),
      L(T('I will ensure that my work is up to date before I leave and that any outstanding tasks are handed over.', "I'll make sure my work is up to date and hand over anything outstanding before I go.", "I'll wrap up my current work and hand over anything outstanding before I go.")),
      has('cover') ? T(`${v('cover')} has kindly agreed to cover for me while I am away.`, `${v('cover')} has agreed to cover for me while I'm away.`, `${v('cover')} has said they'll cover for me.`) : null,
      T('Please let me know if these dates are suitable.', 'Please let me know if these dates work.', 'Let me know if that works!')] },
  { id: 'work-from-home', group: HR, name: 'Work from home request', kw: 'work from home wfh remote request', fields: ['recipient', 'date', 'reason?'], labels: { recipient: "Manager's name", reason: 'Reason (optional)' },
    subjects: ({ v, T }) => [`Work from home request: ${v('date')}`, `Working remotely on ${v('date')}`, T('Request to work from home', 'WFH request', 'WFH?')],
    body: ({ v, has, T, L }) => {
      const r = has('reason') ? `, as ${v('reason')}` : '';
      return [T(`I would like to request permission to work from home on ${v('date')}${r}.`, `I'd like to work from home on ${v('date')}${r}.`, `Would it be OK if I work from home on ${v('date')}${r}?`),
        T('I will be available online throughout my usual working hours and reachable by email, phone and chat.', "I'll be online during my usual hours and reachable by email, phone and chat.", "I'll be online as usual and easy to reach on chat or phone."),
        L(T('My current tasks can all be completed remotely, and I do not expect any impact on my deadlines.', 'All my current work can be done remotely, so there should be no impact on deadlines.', "Nothing on my plate needs me in the office, so it won't affect anything.")),
        L(T('Thank you for considering my request.', 'Thanks for considering it.', 'Thanks!'))];
    } },
  { id: 'resignation', group: HR, name: 'Resignation', kw: 'resignation resign quit notice leaving job', fields: ['recipient', 'position', 'company', 'lastDay'], labels: { recipient: "Manager's name" }, sign: { formal: 'Sincerely' },
    subjects: ({ T, name }) => [`Resignation - ${name}`, 'Letter of resignation', T('Notice of resignation', 'My resignation', 'My resignation')],
    body: ({ v, T, L }) => [
      T(`Please accept this email as formal notice of my resignation from my position as ${v('position')} at ${v('company')}. My last day of work will be ${v('lastDay')}.`, `I'm writing to let you know that I'm resigning from my role as ${v('position')} at ${v('company')}. My last day will be ${v('lastDay')}.`, `I wanted to let you know that I've decided to leave my role as ${v('position')} at ${v('company')}. My last day will be ${v('lastDay')}.`),
      L(T('I am grateful for the opportunities I have been given during my time here, and for your support and guidance.', "I'm grateful for the opportunities I've had here and for your support.", "I've really enjoyed working with you and the team, and I'm grateful for everything I've learned.")),
      T('I will do everything I can to ensure a smooth handover of my responsibilities before I leave.', "I'll do everything I can to make the handover smooth.", "I'll make sure everything is handed over properly before I go."),
      L(T('Thank you again, and I wish you and the company every success in the future.', 'Thanks again, and I wish you and the team all the best.', 'Thanks again - I hope we stay in touch.'))] },
  { id: 'raise-request', group: HR, name: 'Salary / raise request', kw: 'raise salary pay increase compensation review promotion', fields: ['recipient', 'position', 'achievements', 'amount?'], labels: { recipient: "Manager's name", amount: 'Salary you are asking for' },
    subjects: ({ T, name }) => ['Request to discuss my salary', `Salary review - ${name}`, T('Request for a compensation review', 'Can we discuss my compensation?', 'Chat about my salary?')],
    body: ({ v, has, T, L, list }) => [
      T(`I would like to request a meeting to discuss my compensation in my role as ${v('position')}.`, `I'd like to set up a time to talk about my salary as ${v('position')}.`, `Could we find some time to talk about my salary as ${v('position')}?`),
      T(`Over the past year, I have taken on additional responsibilities and contributed the following:\n${list('achievements')}`, `Over the past year I've taken on more responsibility, including:\n${list('achievements')}`, `This past year I've taken on a lot more, including:\n${list('achievements')}`),
      has('amount') ? T(`Based on these contributions and current market rates for similar roles, I would like to propose a salary of ${v('amount')}.`, `Based on this and market rates for similar roles, I'd like to propose ${v('amount')}.`, `Given all that, I'd like to ask for ${v('amount')}.`) : L(T('I believe these contributions merit a review of my salary.', 'I believe this justifies a review of my salary.', "I think it's a good time to revisit my salary.")),
      L(T('I would welcome the opportunity to discuss this at a time convenient for you.', "I'd welcome a chance to discuss this when it suits you.", 'Happy to chat whenever suits you.')),
      T('Thank you for your consideration.', 'Thanks for considering this.', 'Thanks!')] },
  { id: 'absence-notice', group: HR, name: 'Notice of absence', kw: 'absence absent appointment notice out day off', fields: ['recipient', 'date', 'reason'], labels: { recipient: "Manager's name", reason: 'Reason', },
    subjects: ({ v, T, name }) => [`Absence on ${v('date')}`, `Notice of absence - ${name}`, T('Notification of absence', 'Planned absence', "Heads-up: I'll be out")],
    body: ({ v, T, L }) => [
      T(`I am writing to inform you that I will be absent on ${v('date')} due to ${v('reason')}.`, `I wanted to let you know that I'll be absent on ${v('date')} because of ${v('reason')}.`, `Just a heads-up that I'll be out on ${v('date')} because of ${v('reason')}.`),
      L(T('I will make sure that any urgent work is completed beforehand, and I will catch up on anything I miss on my return.', "I'll finish anything urgent beforehand and catch up when I'm back.", "I'll get anything urgent done before then and catch up after.")),
      T('Please let me know if you need anything from me before then.', 'Let me know if you need anything before then.', 'Let me know if you need anything!')] },

  /* ------------------------------ Job search ------------------------------ */
  { id: 'job-application', group: JOB, name: 'Job application', kw: 'job application apply cover letter cv resume position', fields: ['recipient', 'position', 'company', 'experience', 'source?'], labels: { recipient: "Hiring manager's name" }, sign: { formal: 'Sincerely' },
    subjects: ({ v, T, cap, name }) => [`Application for ${v('position')}`, `${cap(v('position'))} application - ${name}`, T(`Application: ${v('position')} position at ${v('company')}`, `Applying for the ${v('position')} role`, `${cap(v('position'))} role at ${v('company')}`)],
    body: ({ v, has, T, L }) => {
      const src = has('source') ? `, which I saw advertised on ${v('source')}` : '';
      return [T(`I am writing to apply for the position of ${v('position')} at ${v('company')}${src}.`, `I'm writing to apply for the ${v('position')} role at ${v('company')}${src}.`, `I'm excited to apply for the ${v('position')} role at ${v('company')}${src}.`),
        T(`I bring ${v('experience')}, and I am confident that my skills would allow me to make a strong contribution to your team.`, `I have ${v('experience')}, and I'm confident I could make a strong contribution to your team.`, `I have ${v('experience')}, and I'd love to bring that to your team.`),
        L(T(`I am particularly drawn to ${v('company')} because of its reputation and the opportunity to work on meaningful projects.`, `${v('company')} particularly appeals to me because of its reputation and the chance to work on meaningful projects.`, `What draws me to ${v('company')} is its reputation and the kind of work your team does.`)),
        T('I have attached my CV for your review and would welcome the opportunity to discuss my application further.', "I've attached my CV and would welcome the chance to talk further.", "My CV is attached - I'd love to chat more."),
        L(T('Thank you for considering my application. I look forward to hearing from you.', 'Thanks for your time - I look forward to hearing from you.', 'Thanks for your time!'))];
    } },
  { id: 'recruiter-outreach', group: JOB, name: 'Cold outreach to a recruiter', kw: 'recruiter cold email outreach job opportunity headhunter', fields: ['recipient', 'company', 'position', 'experience'], labels: { recipient: "Recruiter's name", position: 'Role you are looking for' },
    subjects: ({ v, T, cap }) => [`${cap(v('position'))} opportunities at ${v('company')}`, `Interested in ${v('position')} roles at ${v('company')}`, T(`Enquiry regarding ${v('position')} opportunities`, `Exploring ${v('position')} roles`, `Quick question about ${v('position')} roles`)],
    body: ({ v, T, L }) => [
      T(`I am reaching out to express my interest in ${v('position')} opportunities at ${v('company')}.`, `I'm reaching out because I'm interested in ${v('position')} roles at ${v('company')}.`, `I hope you don't mind me reaching out - I'm really interested in ${v('position')} roles at ${v('company')}.`),
      T(`I have ${v('experience')}, and I believe my background would be a good fit for your team.`, `I have ${v('experience')} and think my background could be a good fit.`, `I have ${v('experience')} and think I could be a great fit.`),
      L(T('I would be grateful if you could let me know whether there are any current or upcoming openings that match my profile.', 'Are there any current or upcoming openings that might match my profile?', 'Are there any openings coming up that might be a match?')),
      T('I have attached my CV and would welcome a brief call at your convenience.', "I've attached my CV and would be glad to have a quick call whenever suits you.", "My CV's attached - happy to hop on a quick call anytime."),
      L(THANKS(T))] },
  { id: 'interview-follow-up', group: JOB, name: 'Follow-up after interview', kw: 'interview follow up status decision update hiring', fields: ['recipient', 'position', 'company', 'date'], labels: { recipient: "Interviewer's name", date: 'Interview date' },
    subjects: ({ v, T, cap }) => [`Following up on my interview for ${v('position')}`, `${cap(v('position'))} interview - follow-up`, T(`Follow-up regarding the ${v('position')} position`, `Checking in on the ${v('position')} role`, `Any news on the ${v('position')} role?`)],
    body: ({ v, T, L }) => [
      T(`I am writing to follow up on my interview for the ${v('position')} position at ${v('company')} on ${v('date')}.`, `I wanted to follow up on my interview for the ${v('position')} role at ${v('company')} on ${v('date')}.`, `I wanted to check in after our chat about the ${v('position')} role at ${v('company')} on ${v('date')}.`),
      T('I remain very interested in the role and would be grateful for any update you can share on the timeline for a decision.', "I'm still very interested in the role and would appreciate any update on the timeline.", "I'm still really excited about the role - is there any news on timing?"),
      L(T('Please let me know if there is any further information I can provide.', 'Let me know if I can send anything else.', 'Happy to send anything else you need.')),
      L(THANKS(T))] },
  { id: 'interview-thank-you', group: JOB, name: 'Thank-you after interview', kw: 'interview thank you note after interview appreciation', fields: ['recipient', 'position', 'company', 'highlight?'], labels: { recipient: "Interviewer's name" },
    subjects: ({ v, T }) => [`Thank you - ${v('position')} interview`, 'Thank you for your time today', T('Thank you for the interview opportunity', 'Thanks for meeting with me', 'Great to meet you today')],
    body: ({ v, has, T, L }) => [
      T(`Thank you for taking the time to meet with me today to discuss the ${v('position')} position at ${v('company')}.`, `Thank you for meeting with me today about the ${v('position')} role at ${v('company')}.`, `Thanks so much for chatting with me today about the ${v('position')} role at ${v('company')}.`),
      has('highlight') ? T(`I particularly enjoyed our discussion about ${v('highlight')}.`, `I especially enjoyed talking about ${v('highlight')}.`, `I really enjoyed our conversation about ${v('highlight')}.`) : null,
      T('Our conversation strengthened my enthusiasm for the role, and I am confident that my experience would allow me to contribute from day one.', "It made me even more excited about the role, and I'm confident I could contribute from day one.", 'I came away even more excited about the role and the team.'),
      L(T('Please do not hesitate to contact me if you need any further information.', "Let me know if there's anything else you need from me.", 'Let me know if you need anything else from me!')),
      L(T('I look forward to hearing from you.', 'Looking forward to hearing from you.', 'Hope to talk again soon.'))] },
  { id: 'accept-offer', group: JOB, name: 'Accept a job offer', kw: 'accept job offer acceptance yes start date', fields: ['recipient', 'position', 'company', 'startDate', 'salary?'], labels: { startDate: 'Start date' },
    subjects: ({ v, T, name }) => [`Job offer acceptance - ${name}`, `Accepting the ${v('position')} offer`, T(`Acceptance of offer: ${v('position')}`, 'Offer accepted', 'Yes - I accept!')],
    body: ({ v, has, T, L }) => [
      T(`Thank you for offering me the position of ${v('position')} at ${v('company')}. I am delighted to formally accept.`, `Thank you for offering me the ${v('position')} role at ${v('company')}. I'm delighted to accept.`, `Thank you so much for the offer - I'm thrilled to accept the ${v('position')} role at ${v('company')}!`),
      has('salary') ? T(`As discussed, I understand that the starting salary will be ${v('salary')}, and I look forward to starting on ${v('startDate')}.`, `As discussed, my starting salary will be ${v('salary')}, and I'll start on ${v('startDate')}.`, `Confirming the salary of ${v('salary')} and my start date of ${v('startDate')}.`) : T(`I confirm that I will start on ${v('startDate')}.`, `I'm confirming my start date of ${v('startDate')}.`, `See you on ${v('startDate')}!`),
      L(T('Please let me know if there is any paperwork I should complete or anything I should prepare before my first day.', "Let me know if there's any paperwork to complete or anything I should prepare before day one.", "Let me know if there's anything I need to sort out before day one.")),
      L(T('I look forward to joining the team.', "I'm looking forward to joining the team.", "Can't wait to get started!"))] },
  { id: 'decline-offer', group: JOB, name: 'Decline a job offer', kw: 'decline job offer reject turn down', fields: ['recipient', 'position', 'company', 'reason?'], labels: { reason: 'Reason (optional)' },
    subjects: ({ v, T, cap }) => [`${cap(v('position'))} offer`, `Regarding the ${v('position')} offer`, T('Response to your job offer', 'My decision on the offer', 'Thank you for the offer')],
    body: ({ v, has, T, L }) => {
      const r = has('reason') ? `, as ${v('reason')}` : '';
      return [T(`Thank you very much for offering me the position of ${v('position')} at ${v('company')}.`, `Thank you for offering me the ${v('position')} role at ${v('company')}.`, `Thank you so much for the offer for the ${v('position')} role at ${v('company')}.`),
        T(`After careful consideration, I have decided to decline the offer${r}.`, `After a lot of thought, I've decided not to accept the offer${r}.`, `It was a tough call, but I've decided not to take it${r}.`),
        L(T('This was not an easy decision, and I am very grateful for the time you and your team invested in me during the process.', "It wasn't an easy decision, and I'm grateful for the time you and the team put into the process.", 'I really appreciate all the time you and the team gave me.')),
        T('I hope our paths cross again in the future.', 'I hope we can stay in touch.', "I'd love to stay in touch.")];
    } },
  { id: 'referral-request', group: JOB, name: 'Ask for a referral', kw: 'referral refer recommend job friend contact', fields: ['recipient', 'company', 'position', 'jobLink?'],
    subjects: ({ v, T }) => [`Referral request: ${v('position')} at ${v('company')}`, 'Would you be open to referring me?', T(`Request for a referral at ${v('company')}`, `Question about the ${v('position')} role at ${v('company')}`, 'Quick favour?')],
    body: ({ v, has, T, L, an }) => [
      T(`I hope you are well. I noticed that ${v('company')} is hiring for ${an(v('position'))} and I am very interested in applying.`, `I hope you're well! I saw that ${v('company')} is hiring ${an(v('position'))}, and I'm very interested.`, `Hope all is good! I saw ${v('company')} is hiring ${an(v('position'))} and I'm really keen to apply.`),
      has('jobLink') ? `${T('The job posting is here:', 'Here is the posting:', "Here's the posting:")} ${v('jobLink')}` : null,
      T('Would you be willing to refer me for the role? I would be happy to send my CV and a short summary of my experience to make it as easy as possible.', "Would you be open to referring me? I'm happy to send my CV and a short summary to make it easy.", 'Would you be up for referring me? I can send my CV and a quick blurb to make it easy.'),
      L(T('I completely understand if this is not possible, and I appreciate you considering it either way.', "No worries at all if it's not possible - I appreciate you considering it.", 'Totally fine if not - thanks for thinking about it either way!'))] },
  { id: 'networking', group: JOB, name: 'Networking / informational chat', kw: 'networking coffee chat informational interview mentor advice', fields: ['recipient', 'field', 'source?'], labels: { source: 'How you found them' },
    subjects: ({ v, T }) => ['Introduction and a quick question', `Learning about ${v('field')}`, T(`Request for a brief conversation about ${v('field')}`, 'Would you be open to a short chat?', 'Coffee chat?')],
    body: ({ v, has, T, L }) => {
      const src = has('source') ? ` since finding you through ${v('source')}` : '';
      return [T(`I have been following your work in ${v('field')} with great interest${src}.`, `I've been following your work in ${v('field')}${src} and really admire it.`, `I've been following your work in ${v('field')}${src} - really impressive stuff.`),
        T('I am currently exploring this field myself, and I would greatly value the opportunity to learn from your experience.', "I'm exploring this area myself and would love to learn from your experience.", "I'm getting into this area myself and would love to hear how you got started."),
        T('Would you be open to a brief 20-minute call at a time that suits you?', 'Would you be open to a 20-minute call sometime in the next few weeks?', 'Would you be up for a quick 20-minute chat sometime?'),
        L(T('I understand that you are busy, so I would be grateful for any time you can spare.', "I know you're busy, so I'd really appreciate any time you can spare.", "No worries if you're too busy!"))];
    } },

  /* ------------------------------ Business & customers ------------------------------ */
  { id: 'complaint', group: BIZ, name: 'Complaint', kw: 'complaint complain problem faulty customer service', fields: ['recipient?', 'company', 'product', 'orderNumber?', 'issue', 'resolution'], labels: { recipient: "Recipient's name (optional)" },
    subjects: ({ v, has, T }) => { const on = has('orderNumber') ? ` (order ${v('orderNumber')})` : ''; return [`Complaint: ${v('product')}${on}`, `Problem with ${v('product')}${on}`, T(`Formal complaint regarding ${v('product')}`, `Issue with ${v('product')}`, `Problem with ${v('product')}`)]; },
    body: ({ v, has, T, L }) => {
      const on = has('orderNumber') ? `, order number ${v('orderNumber')},` : '';
      return [T(`I am writing to complain about ${v('product')}${on} that I purchased from ${v('company')}.`, `I'm writing about a problem with ${v('product')}${on} that I bought from ${v('company')}.`, `I'm getting in touch about a problem with ${v('product')}${on} from ${v('company')}.`),
        T(`Unfortunately, ${v('issue')}.`, `Unfortunately, ${v('issue')}.`, `Sadly, ${v('issue')}.`),
        L(T('This is disappointing, as I expected a much higher standard of quality.', 'This is disappointing, as I expected better quality.', "That's pretty disappointing.")),
        T(`To resolve this matter, I would like ${v('resolution')}.`, `To put this right, I'd like ${v('resolution')}.`, `Could you help me out with ${v('resolution')}?`),
        L(T('I look forward to your response and to a resolution of this problem within 14 days.', 'I look forward to hearing from you soon.', 'Thanks for your help!'))];
    } },
  { id: 'refund-request', group: BIZ, name: 'Refund request', kw: 'refund money back return purchase order', fields: ['recipient?', 'company', 'product', 'orderNumber', 'date', 'reason', 'amount?'], labels: { recipient: "Recipient's name (optional)", date: 'Purchase date', reason: 'Why you want a refund', amount: 'Amount paid' },
    subjects: ({ v, T }) => [`Refund request: order ${v('orderNumber')}`, `Refund for ${v('product')}`, T(`Request for refund - order ${v('orderNumber')}`, 'Refund request', 'Can I get a refund?')],
    body: ({ v, has, T, L }) => [
      T(`I am writing to request a refund for ${v('product')} (order ${v('orderNumber')}), which I purchased from ${v('company')} on ${v('date')}.`, `I'd like to request a refund for ${v('product')} (order ${v('orderNumber')}), which I bought from ${v('company')} on ${v('date')}.`, `I'd like to return ${v('product')} (order ${v('orderNumber')}) that I bought from ${v('company')} on ${v('date')}, and get a refund.`),
      T(`The reason for my request is that ${v('reason')}.`, `The reason is that ${v('reason')}.`, `Unfortunately, ${v('reason')}.`),
      has('amount') ? T(`I would be grateful if the full amount of ${v('amount')} could be refunded to my original payment method.`, `Please refund the ${v('amount')} to my original payment method.`, `Could you refund the ${v('amount')} to my card?`) : T('I would be grateful if the refund could be made to my original payment method.', 'Please refund it to my original payment method.', 'Could you refund it to my card?'),
      L(T('Please let me know if you require any further information or would like me to return the item.', 'Let me know if you need anything else or want me to send the item back.', 'Happy to send it back if needed.'))] },
  { id: 'quote-request', group: BIZ, name: 'Quote request', kw: 'quote quotation pricing estimate supplier rfq', fields: ['recipient?', 'company?', 'product', 'quantity?', 'by?'], labels: { recipient: "Recipient's name (optional)", company: 'Your company', product: 'What you need', by: 'Quote needed by' },
    subjects: ({ v, T }) => [`Quote request: ${v('product')}`, `Request for pricing - ${v('product')}`, T('Request for quotation', 'Could you send a quote?', 'Pricing question')],
    body: ({ v, has, T, L }) => {
      const q = has('quantity') ? ` (quantity: ${v('quantity')})` : '';
      return [has('company') ? T(`I am writing on behalf of ${v('company')}.`, `I'm getting in touch on behalf of ${v('company')}.`, `I'm with ${v('company')}.`) : null,
        T(`I would like to request a quotation for ${v('product')}${q}.`, `Could you send me a quote for ${v('product')}${q}?`, `I'm looking for a price for ${v('product')}${q}.`),
        L(T('Please include pricing, delivery times, payment terms and any applicable discounts.', 'Please include pricing, delivery times and payment terms.', 'Could you include price, delivery time and payment terms?')),
        has('by') ? T(`We would appreciate receiving your quotation by ${v('by')}.`, `It would be great to have the quote by ${v('by')}.`, `Ideally I'd need it by ${v('by')}.`) : null,
        T('Thank you, and I look forward to hearing from you.', 'Thanks - looking forward to hearing from you.', 'Thanks a lot!')];
    } },
  { id: 'payment-reminder', group: BIZ, name: 'Payment reminder', kw: 'payment reminder overdue invoice unpaid late chase', fields: ['recipient', 'invoice', 'amount', 'dueDate'],
    subjects: ({ v, T }) => [`Payment reminder: invoice ${v('invoice')}`, `Invoice ${v('invoice')} - payment due ${v('dueDate')}`, T(`Reminder: outstanding invoice ${v('invoice')}`, `Friendly reminder: invoice ${v('invoice')}`, `Quick reminder about invoice ${v('invoice')}`)],
    body: ({ v, T, L }) => [
      T(`This is a reminder that invoice ${v('invoice')} for ${v('amount')} was due for payment on ${v('dueDate')}.`, `Just a reminder that invoice ${v('invoice')} for ${v('amount')} was due on ${v('dueDate')}.`, `Just a quick nudge - invoice ${v('invoice')} for ${v('amount')} was due on ${v('dueDate')}.`),
      T('According to our records, payment has not yet been received. I would be grateful if you could arrange payment at your earliest convenience.', "We haven't received payment yet, so I'd appreciate it if you could arrange it soon.", "It looks like it hasn't come through yet - could you take a look when you get a chance?"),
      L(T('If payment has already been made, please disregard this message. A copy of the invoice is attached for your reference.', "If you've already paid, please ignore this message. I've attached a copy of the invoice for reference.", "If it's already on its way, just ignore this! I've attached the invoice again in case it's handy.")),
      L(T('Please let me know if you have any questions regarding this invoice.', 'Let me know if you have any questions.', 'Thanks!'))] },
  { id: 'invoice-sent', group: BIZ, name: 'Invoice sent', kw: 'invoice send bill payment attached', fields: ['recipient', 'invoice', 'amount', 'dueDate', 'project?'],
    subjects: ({ v, has, T, name }) => [`Invoice ${v('invoice')}${has('project') ? ` - ${v('project')}` : ''}`, `Invoice ${v('invoice')} from ${name}`, T(`Invoice ${v('invoice')} - payment due ${v('dueDate')}`, `Your invoice ${v('invoice')}`, `Invoice ${v('invoice')} attached`)],
    body: ({ v, has, T, L }) => {
      const p = has('project') ? ` for ${v('project')}` : '';
      return [T(`Please find attached invoice ${v('invoice')} for ${v('amount')}${p}.`, `Attached is invoice ${v('invoice')} for ${v('amount')}${p}.`, `I've attached invoice ${v('invoice')} for ${v('amount')}${p}.`),
        T(`Payment is due by ${v('dueDate')}. Payment details are included on the invoice.`, `Payment is due by ${v('dueDate')}, and payment details are on the invoice.`, `It's due by ${v('dueDate')} - payment details are on the invoice.`),
        L(T('Please let me know if you have any questions or require any further information.', 'Let me know if you have any questions.', 'Any questions, just let me know.')),
        L(T('Thank you for your business.', 'Thanks for your business.', 'Thanks again - it was great working with you!'))];
    } },
  { id: 'customer-apology', group: BIZ, name: 'Apology to a customer', kw: 'apology sorry customer mistake service recovery', fields: ['recipient', 'issue', 'resolution'], labels: { recipient: "Customer's name", issue: 'What went wrong', resolution: 'What you are doing to fix it' },
    subjects: ({ v, T }) => ['Our apologies', `We're sorry about ${v('issue')}`, T(`An apology regarding ${v('issue')}`, `Sorry about ${v('issue')}`, `So sorry about ${v('issue')}`)],
    body: ({ v, T, L }) => [
      T(`Please accept our sincere apologies for ${v('issue')}.`, `I'm sorry for ${v('issue')}.`, `I'm really sorry about ${v('issue')}.`),
      L(T('We understand how frustrating this must have been, and it is not the standard of service we aim to provide.', "I understand how frustrating this must have been, and it's not the service we aim for.", "I know how frustrating that must have been - it's not what we want for you.")),
      T(`To put things right, ${v('resolution')}.`, `To make it right, ${v('resolution')}.`, `To make up for it, ${v('resolution')}.`),
      L(T('We have also reviewed our processes to help prevent this from happening again.', "We've also looked at what went wrong so it doesn't happen again.", "We've also looked into what went wrong so it won't happen again.")),
      T('Thank you for your patience and understanding.', 'Thanks for your patience.', 'Thanks so much for bearing with us.')] },
  { id: 'order-delay', group: BIZ, name: 'Order delay notice', kw: 'order delay shipping late delivery customer notice', fields: ['recipient', 'orderNumber', 'newDate', 'reason?'], labels: { recipient: "Customer's name", newDate: 'New delivery date', reason: 'Reason (optional)' },
    subjects: ({ v, T }) => [`Update on your order ${v('orderNumber')}`, `Your order ${v('orderNumber')} is delayed`, T(`Delay to order ${v('orderNumber')}: revised delivery date`, `New delivery date for order ${v('orderNumber')}`, `Heads-up: order ${v('orderNumber')} is running late`)],
    body: ({ v, has, T, L }) => {
      const r = has('reason') ? ` due to ${v('reason')}` : '';
      return [T(`We regret to inform you that your order ${v('orderNumber')} has been delayed${r}.`, `I'm sorry to let you know that your order ${v('orderNumber')} has been delayed${r}.`, `Sorry - your order ${v('orderNumber')} is running a bit late${r}.`),
        T(`The new expected delivery date is ${v('newDate')}.`, `It should now arrive by ${v('newDate')}.`, `It should now be with you by ${v('newDate')}.`),
        L(T('We sincerely apologise for any inconvenience. If you would prefer to cancel your order for a full refund, please reply to this email.', "Sorry for the inconvenience. If you'd rather cancel for a full refund, just reply to this email.", "If you'd rather cancel and get a full refund, just reply and we'll sort it out.")),
        T('Thank you for your patience.', 'Thanks for your patience.', 'Thanks for bearing with us!')];
    } },
  { id: 'partnership-pitch', group: BIZ, name: 'Partnership pitch', kw: 'partnership pitch collaboration proposal business development sales', fields: ['recipient', 'company', 'yourCompany', 'idea'], labels: { company: 'Their company' },
    subjects: ({ v, T }) => [`Partnership idea: ${v('yourCompany')} and ${v('company')}`, `${v('yourCompany')} x ${v('company')}`, T(`Partnership proposal from ${v('yourCompany')}`, `An idea for ${v('company')}`, 'Working together?')],
    body: ({ v, T, L }) => [
      T(`I am contacting you on behalf of ${v('yourCompany')} regarding a potential partnership with ${v('company')}.`, `I'm reaching out from ${v('yourCompany')} with an idea for a partnership with ${v('company')}.`, `I'm with ${v('yourCompany')}, and I have an idea I think ${v('company')} might like.`),
      T(`Specifically, we propose ${v('idea')}.`, `The idea: ${v('idea')}.`, `Here's the idea: ${v('idea')}.`),
      L(T('We believe this would create real value for both of our customer bases while requiring modest effort from each side.', 'I think it could bring real value to both our audiences without much effort on either side.', "I think both our audiences would love it, and it wouldn't take much to set up.")),
      T('Would you be open to a 20-minute call in the coming weeks to explore this further?', 'Would you be open to a 20-minute call to talk it through?', 'Fancy a quick 20-minute call to talk it over?')] },

  /* ------------------------------ School ------------------------------ */
  { id: 'professor-question', group: SCH, name: 'Email to a professor', kw: 'professor teacher lecturer question class course university student', fields: ['recipient', 'course', 'question'], labels: { recipient: "Professor's name" },
    subjects: ({ v, T }) => [`Question about ${v('course')}`, `${v('course')}: question`, T(`Query regarding ${v('course')}`, `Quick question about ${v('course')}`, `Question about ${v('course')}`)],
    body: ({ v, T, L, raw }) => [
      T(`I am a student in your ${v('course')} class, and I am writing with a question.`, `I'm a student in your ${v('course')} class and have a question.`, `I'm in your ${v('course')} class and had a quick question.`),
      raw('question'),
      L(T('I have reviewed the course materials but was unable to find the answer there.', "I've checked the course materials but couldn't find the answer.", "I checked the slides but couldn't find it.")),
      T('Thank you for your time, and I look forward to your reply.', 'Thanks for your time.', 'Thanks so much!')] },
  { id: 'assignment-extension', group: SCH, name: 'Assignment extension', kw: 'assignment extension homework essay late deadline student', fields: ['recipient', 'course', 'assignment', 'deadline', 'newDate', 'reason'], labels: { recipient: "Professor's name", deadline: 'Due date', newDate: 'New date you are asking for' },
    subjects: ({ v, T, cap }) => [`Extension request: ${v('assignment')}`, `${v('course')} - ${v('assignment')} extension`, T(`Request for an extension on ${v('assignment')}`, `Could I have an extension on ${v('assignment')}?`, `Extension for ${v('assignment')}?`)].map(cap),
    body: ({ v, T, L }) => [
      T(`I am writing to request an extension for ${v('assignment')} in ${v('course')}, which is due on ${v('deadline')}.`, `I'd like to ask for an extension on ${v('assignment')} for ${v('course')}, due on ${v('deadline')}.`, `Would it be possible to get an extension on ${v('assignment')} for ${v('course')}? It's due on ${v('deadline')}.`),
      T(`Unfortunately, because of ${v('reason')}, I have been unable to complete it to the standard I would like.`, `Because of ${v('reason')}, I haven't been able to finish it to the standard I'd like.`, `Because of ${v('reason')}, I've fallen behind on it.`),
      T(`Would it be possible to submit it by ${v('newDate')}?`, `Could I submit it by ${v('newDate')}?`, `Could I hand it in by ${v('newDate')}?`),
      L(T('I can provide supporting documentation if required. Thank you for considering my request.', 'I can send supporting documents if needed. Thanks for considering this.', 'I can send documentation if that helps. Thanks for understanding!'))] },
  { id: 'recommendation-request', group: SCH, name: 'Recommendation letter request', kw: 'recommendation letter reference professor teacher graduate application', fields: ['recipient', 'program', 'deadline', 'course?'], labels: { recipient: "Professor's name", deadline: 'Letter due by', course: 'Course you took with them' },
    subjects: ({ v, T }) => ['Recommendation letter request', `Request for a letter of recommendation - ${v('program')}`, T(`Request for a reference for ${v('program')}`, 'Would you write me a recommendation?', 'Recommendation letter?')],
    body: ({ v, has, T, L }) => [
      T(`I am applying for ${v('program')}, and I would be honoured if you would write a letter of recommendation on my behalf.`, `I'm applying for ${v('program')}, and I'd be grateful if you would write a letter of recommendation for me.`, `I'm applying for ${v('program')}, and I'd love it if you could write me a recommendation.`),
      has('course') ? T(`I greatly enjoyed your ${v('course')} class, which strongly shaped my interest in this field.`, `I really enjoyed your ${v('course')} class, which shaped my interest in this field.`, `Your ${v('course')} class is a big part of why I'm applying.`) : null,
      T(`The deadline for the letter is ${v('deadline')}.`, `The letter is due by ${v('deadline')}.`, `It's due by ${v('deadline')}.`),
      L(T('I would be happy to provide my CV, personal statement and any other information that would be helpful.', "I'm happy to send my CV, personal statement or anything else that would help.", 'I can send my CV and personal statement to make it easier.')),
      T('Thank you very much for considering my request.', 'Thanks for considering it.', 'Thanks so much either way!')] },
  { id: 'missed-class', group: SCH, name: 'Missed class', kw: 'missed class absence lecture student sick', fields: ['recipient', 'course', 'date', 'reason'], labels: { recipient: "Professor's name", date: 'Date of the class' },
    subjects: ({ v, T }) => [`Absence from ${v('course')} on ${v('date')}`, `Missed class on ${v('date')}`, T(`Notification of absence - ${v('course')}`, `Missing class on ${v('date')}`, `Missing class on ${v('date')}`)],
    body: ({ v, T, L }) => [
      T(`I am writing to let you know that I was unable to attend ${v('course')} on ${v('date')} due to ${v('reason')}.`, `I wanted to let you know that I couldn't attend ${v('course')} on ${v('date')} because of ${v('reason')}.`, `Sorry I missed ${v('course')} on ${v('date')} - I had ${v('reason')}.`),
      T('Could you please let me know what material was covered and whether there is anything I should complete to catch up?', "Could you let me know what was covered and if there's anything I should do to catch up?", 'Is there anything I should catch up on?'),
      L(T('I will also review the slides and check with my classmates. Thank you for your understanding.', "I'll also go through the slides and check with classmates. Thanks for understanding.", "I'll check the slides and ask classmates too. Thanks!"))] },

  /* ------------------------------ Personal ------------------------------ */
  { id: 'thank-you', group: PER, name: 'Thank you', kw: 'thank you thanks gratitude appreciation', fields: ['recipient', 'reason'], labels: { reason: 'What you are thanking them for' },
    subjects: ({ v, T }) => ['Thank you!', `Thank you for ${v('reason')}`, T('With thanks', 'Thanks so much', 'You are a star')],
    body: ({ v, T, L }) => [
      T(`I wanted to thank you sincerely for ${v('reason')}.`, `I wanted to say thank you for ${v('reason')}.`, `Thank you so much for ${v('reason')}!`),
      L(T('Your kindness and generosity were greatly appreciated, and they made a real difference.', 'It really made a difference, and I appreciate it more than you know.', "It honestly made such a difference - I don't know what I'd have done without you.")),
      T('Please let me know if I can ever return the favour.', 'Let me know if I can ever return the favour.', 'I owe you one - let me know when I can return the favour!')] },
  { id: 'congratulations', group: PER, name: 'Congratulations', kw: 'congratulations congrats promotion wedding new job achievement', fields: ['recipient', 'achievement'],
    subjects: ({ v, T }) => ['Congratulations!', `Congratulations on ${v('achievement')}`, T('Warm congratulations', 'Great news!', 'Amazing news!')],
    body: ({ v, T, L }) => [
      T(`Please accept my warmest congratulations on ${v('achievement')}.`, `Congratulations on ${v('achievement')}!`, `Huge congratulations on ${v('achievement')}!`),
      L(T('This is a well-deserved recognition of your hard work and dedication.', "It's well deserved after all your hard work.", 'You totally deserve it - all that hard work paid off.')),
      T('I wish you every success in this next chapter.', 'Wishing you all the best with what comes next.', "Can't wait to see what you do next. Let's celebrate soon!")] },
  { id: 'condolences', group: PER, name: 'Condolences', kw: 'condolences sympathy loss death grief bereavement', fields: ['recipient', 'deceased?'], sign: { formal: 'With deepest sympathy', neutral: 'With sympathy', friendly: 'Thinking of you' },
    subjects: ({ T }) => ['With sympathy', 'Thinking of you', T('My deepest condolences', 'With heartfelt condolences', 'Sending love')],
    body: ({ v, has, T, L }) => [
      has('deceased') ? T(`I was deeply saddened to hear of the passing of ${v('deceased')}.`, `I was so sorry to hear about the loss of ${v('deceased')}.`, `I was so sorry to hear about ${v('deceased')}.`) : T('I was deeply saddened to hear of your loss.', 'I was so sorry to hear about your loss.', "I'm so sorry for your loss."),
      L(T('Please accept my heartfelt condolences. My thoughts are with you and your family during this difficult time.', 'My thoughts are with you and your family during this difficult time.', "I'm thinking of you and your family.")),
      T('If there is anything I can do to help, please do not hesitate to let me know.', "If there's anything I can do, please let me know.", "If there's anything at all I can do - meals, errands, or just a chat - I'm here.")] },
  { id: 'invitation', group: PER, name: 'Invitation', kw: 'invitation invite party event dinner celebration rsvp', fields: ['recipient', 'event', 'date', 'time', 'location', 'rsvp?'],
    subjects: ({ v, T, cap }) => [`Invitation: ${cap(v('event'))}`, `You're invited to ${v('event')}`, T(`Invitation to ${v('event')} on ${v('date')}`, `Join us for ${v('event')}`, `Come to ${v('event')}?`)],
    body: ({ v, has, T, L }) => [
      T(`I would like to invite you to ${v('event')} on ${v('date')} at ${v('time')}.`, `I'd like to invite you to ${v('event')} on ${v('date')} at ${v('time')}.`, `We're having ${v('event')} on ${v('date')} at ${v('time')} and would love you to come!`),
      T(`The event will take place at ${v('location')}.`, `It will be held at ${v('location')}.`, `It's at ${v('location')}.`),
      L(T('It would be a pleasure to have you with us.', 'It would be great to see you there.', "It wouldn't be the same without you!")),
      has('rsvp') ? T(`Kindly let me know whether you are able to attend by ${v('rsvp')}.`, `Please let me know if you can make it by ${v('rsvp')}.`, `Let me know by ${v('rsvp')} if you can make it!`) : T('Kindly let me know whether you are able to attend.', 'Please let me know if you can make it.', 'Let me know if you can make it!')] },
  { id: 'reconnect', group: PER, name: 'Reconnect', kw: 'reconnect catch up old friend contact long time', fields: ['recipient', 'lastContact?', 'news?'], labels: { lastContact: 'Where you last met' },
    subjects: ({ T }) => ['It has been a while', 'Catching up', T('Reconnecting', 'Long time no see', 'Long time no talk!')],
    body: ({ v, has, T, L }) => {
      const lc = has('lastContact') ? ` ${v('lastContact')}` : '';
      return [T(`It has been some time since we last spoke${lc}, and I wanted to get back in touch.`, `It's been a while since we last spoke${lc}, and I wanted to reconnect.`, `It's been way too long since we last caught up${lc}!`),
        has('news') ? T(`Since then, ${v('news')}.`, `Since then, ${v('news')}.`, `Quick update from me: ${v('news')}.`) : null,
        T('I would love to hear how you are doing and what you are working on these days.', "I'd love to hear how you're doing and what you're working on.", 'How are you doing? What are you up to these days?'),
        L(T('If you have time in the coming weeks, perhaps we could arrange a call or meet for coffee.', 'If you have time, maybe we could grab a coffee or have a call soon.', 'Fancy grabbing a coffee sometime soon?'))];
    } },
  { id: 'personal-apology', group: PER, name: 'Apology', kw: 'apology sorry apologise apologize mistake friend', fields: ['recipient', 'issue'], labels: { issue: 'What you are apologising for' },
    subjects: ({ v, T }) => ["I'm sorry", 'An apology', T(`My apologies regarding ${v('issue')}`, `Sorry about ${v('issue')}`, `So sorry about ${v('issue')}`)],
    body: ({ v, T, L }) => [
      T(`I want to sincerely apologise for ${v('issue')}.`, `I'm really sorry about ${v('issue')}.`, `I'm so sorry about ${v('issue')}.`),
      L(T('It was not my intention to cause any upset, and I fully understand if you were disappointed.', "I didn't mean to let you down, and I understand if you were upset.", 'I feel terrible about it and totally get it if you were upset.')),
      T('I would like to make it up to you, and I will make sure it does not happen again.', "I'd like to make it up to you, and I'll make sure it doesn't happen again.", 'Let me make it up to you - the first round is on me!'),
      L(T('Thank you for your understanding.', 'Thanks for understanding.', 'Hope you can forgive me!'))] },
];

/* ------------------------------ rendering ------------------------------ */
export const GREETINGS = [['auto', 'Match the tone'], ['dear', 'Dear ...,'], ['hello', 'Hello ...,'], ['hi', 'Hi ...,'], ['morning', 'Good morning ...,'], ['whom', 'To whom it may concern,'], ['none', 'No greeting']];
export const SIGNOFFS = [['auto', 'Match the tone'], ['Kind regards', 'Kind regards'], ['Best regards', 'Best regards'], ['Sincerely', 'Sincerely'], ['Yours faithfully', 'Yours faithfully'], ['Many thanks', 'Many thanks'], ['Thanks', 'Thanks'], ['Best', 'Best'], ['Warm wishes', 'Warm wishes'], ['Cheers', 'Cheers'], ['none', 'No sign-off']];
const AUTO_SIGN = { formal: 'Kind regards', neutral: 'Best regards', friendly: 'Best' };

export const fieldKey = (f) => f.replace(/\?$/, '');
export const isOptional = (f) => f.endsWith('?');
export const labelOf = (tpl, k) => (tpl.labels && tpl.labels[k]) || FIELDS[k].label;

function formatDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return iso;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  const lang = /^en(-|$)/i.test(globalThis.navigator?.language || '') ? navigator.language : 'en-US';
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long', ...(sameYear ? {} : { year: 'numeric' }) });
}
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const an = (w) => `${/^[aeiou]/i.test(w) && !/^(uni|use|eu|one)/i.test(w) ? 'an' : 'a'} ${w}`;

/**
 * Render a template. vals: field values; opts: { tone, length, greeting, signoff, name, sigTitle, sigPhone }
 * Returns { subjects, greeting, paragraphs, signoff, body, missing: [labels] }
 */
export function render(tpl, vals, opts) {
  const tone = opts.tone || 'neutral'; const short = opts.length === 'short';
  const missing = [];
  const keys = tpl.fields.map(fieldKey);
  const val = (k) => {
    const raw = String(vals[k] ?? '').trim();
    if (!raw) return '';
    return FIELDS[k] && FIELDS[k].type === 'date' ? formatDate(raw) : raw;
  };
  const has = (k) => !!val(k);
  const v = (k) => {
    const x = val(k);
    if (x) return FIELDS[k].type === 'area' ? x : x.replace(/[.\s]+$/, '');
    const label = `[${labelOf(tpl, k).replace(/ \((optional|one per line)\)$/, '')}]`;
    if (!missing.includes(label)) missing.push(label);
    return label;
  };
  const list = (k) => (has(k) ? val(k).split(/\r?\n/).map((l) => l.trim().replace(/^[-*•]\s*/, '')).filter(Boolean).map((l) => `- ${l}`).join('\n') : `- ${v(k)}`);
  const raw = (k) => v(k);
  const T = (f, n, fr) => (tone === 'formal' ? f : tone === 'friendly' ? (fr ?? n) : n);
  const L = (x) => (short ? null : x);
  const name = String(opts.name || '').trim() || '[Your name]';
  if (name === '[Your name]') missing.push(name);
  const c = { v, has, T, L, list, raw, an, cap, name };
  const subjects = [...new Set(tpl.subjects(c).filter(Boolean))];
  const paragraphs = tpl.body(c).filter((p) => p != null && p !== '');
  const r = has('recipient') && keys.includes('recipient') ? val('recipient') : '';
  let g = opts.greeting || 'auto';
  if (g === 'auto') g = tpl.noGreeting ? 'none' : tone === 'formal' ? 'dear' : tone === 'friendly' ? 'hi' : 'hello';
  const greeting = {
    dear: r ? `Dear ${r},` : 'Dear Sir or Madam,', hello: r ? `Hello ${r},` : 'Hello,', hi: r ? `Hi ${r},` : 'Hi there,',
    morning: r ? `Good morning ${r},` : 'Good morning,', whom: 'To whom it may concern,', none: '',
  }[g] ?? '';
  let s = opts.signoff || 'auto';
  if (s === 'auto') s = (tpl.sign && tpl.sign[tone]) || AUTO_SIGN[tone];
  const signoff = s === 'none' ? '' : s;
  const sig = [name, String(opts.sigTitle || '').trim(), String(opts.sigPhone || '').trim()].filter(Boolean).join('\n');
  const parts = [];
  if (greeting) parts.push(greeting);
  parts.push(...paragraphs);
  parts.push(signoff ? `${signoff},\n${sig}` : sig);
  return { subjects, greeting, paragraphs, signoff, body: parts.join('\n\n'), missing };
}
