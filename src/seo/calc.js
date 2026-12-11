// SEO and GEO copy for the Calculator tools. Checked against each tool's code.
export default {
  'quilt-backing-planner': {
    "title": "Quilt Backing Fabric Planner",
    "h1": "Quilt Backing Fabric Planner",
    "desc": "Compare vertical and horizontal backing panels, including seam allowances, overhang and fabric yardage.",
    "intro": "Compare vertical and horizontal backing panels, including seam allowances, overhang and fabric yardage.",
    "steps": [
      "Enter the finished quilt dimensions in inches.",
      "Enter usable fabric width, overhang per side and seam allowance per edge.",
      "Compare the number and length of full-width cuts and the yardage for each direction."
    ],
    "about": [
      "Overhang is added on all four sides. Joining two panels consumes two seam allowances. The planner compares two full-width layouts and rounds purchases up to the next eighth of a yard."
    ],
    "faq": [
      [
        "What about a directional print?",
        "Use the panel direction that keeps the motif oriented correctly. Pattern matching may need extra fabric."
      ]
    ]
  },
  'recipe-scaler': {
    title: 'Recipe Scaler for Servings and Ingredient Fractions',
    desc: 'Change the serving count of a recipe and copy the scaled ingredients, including mixed numbers and quantity ranges.',
    h1: 'Scale a recipe by serving size',
    intro: 'Use the original and target servings to resize a batch while keeping the ingredient proportions.',
    steps: ['Enter the original and desired serving counts.', 'Paste one ingredient per line with its quantity first, such as 1 ½ cups rice.', 'Review the scaled list and copy it.'],
    about: ['The multiplier is the target serving count divided by the original serving count. Both ends of a range such as 1–2 teaspoons are scaled.'],
    faq: [['What happens to “salt to taste”?', 'Lines without a recognized starting quantity are kept as written and their line numbers appear below the result.']],
  },
  'timesheet-calculator': {
    title: 'Weekly Timesheet Calculator with Breaks and CSV Export',
    desc: 'Calculate time worked for each shift and the week, including overnight shifts and unpaid breaks. Download the timesheet as CSV.',
    h1: 'Calculate weekly work hours',
    intro: 'Enter one shift per day to see daily durations and a weekly total in hours and minutes or decimal hours.',
    steps: ['Enter the start and end times for each day worked.', 'Add any unpaid break in whole minutes.', 'Read the weekly total or download the timesheet as CSV.'],
    about: ['A shift is assigned to its start day. A shift from 22:00 to 06:00 with a 30-minute break counts as 7 hours and 30 minutes.'],
    faq: [['How are overnight shifts counted?', 'An earlier end time is treated as the following day. Durations use the clock times you enter. Equal start and end times count as zero hours.']],
  },
  'group-expense-splitter': {
    title: 'Group Expense Splitter for Trips and Shared Bills',
    desc: 'Enter how much each person paid, split shared costs equally, and copy a list of payments that settles the group.',
    h1: 'Settle expenses with a group',
    intro: 'Combine shared purchases from a trip or household to work out who owes money after everyone has paid different amounts.',
    steps: ['Add everyone sharing the costs.', 'Enter the total each person paid in the same currency.', 'Review or copy the suggested payments.'],
    about: ['The splitter subtracts each person’s equal share from their contribution and matches the people who owe money with those due a reimbursement.'],
    faq: [['Can someone join the split without having paid for anything?', 'Yes. Add their name and leave their amount blank. They will owe their share of the group total.']],
  },
  'unit-converter': {
    title: 'Unit Converter: Length, Weight, Temperature and More',
    desc: 'Free unit converter for length, weight, temperature, area, volume, speed, data, energy, pressure, cooking and 12 more. Exact factors, every unit shown at once.',
    h1: 'Unit Converter Online',
    intro: 'OneForAll Unit Converter is a free online converter for 22 kinds of measurement, from length, weight and temperature to data storage, pressure and cooking measures. It runs in your browser, uses the exact legal conversion factors, and shows your value in every unit of the group at once.',
    steps: [
      'Choose a Quantity, such as Length, Weight / Mass or Temperature.',
      'Type the Value and pick the From and To units.',
      'Read the result and the formula, or click the swap button to reverse the units.',
      'Scroll the table to see the value in every other unit of that quantity.',
    ],
    about: [
      'The 22 quantities are length, weight and mass, temperature, area, volume, speed, time, data storage, data transfer rate, energy, power, pressure, force, angle, frequency, fuel economy, density, torque, cooking measures, acceleration, flow rate, and screen and print units for CSS such as px and rem. Common pairs are preselected, like meters to feet, kg to lb, Celsius to Fahrenheit and liters to US gallons.',
      'Factors are the exact definitions, for example 1 inch = 2.54 cm and 1 lb = 0.45359237 kg, and the arithmetic is exact, so results are free of floating-point rounding errors. Turn on Full precision to see up to 30 digits. A formula line shows how the conversion works, and temperatures below absolute zero are flagged.',
      'Use it for recipes in cups and milliliters, travel speeds in km/h and mph, GB versus GiB storage, tire pressure in bar and psi, or homework. It works on phones and computers, and the last quantity you used is remembered on your device.',
    ],
    faq: [
      ['How many centimeters are in an inch?', 'Exactly 2.54. One inch is defined as 2.54 cm, and the converter uses that exact value.'],
      ['How do I convert Celsius to Fahrenheit?', 'Choose Temperature, enter the Celsius value and pick Fahrenheit. The formula is F = C x 9/5 + 32, and it is shown under the result.'],
      ['What is the difference between GB and GiB?', 'A GB is 1,000,000,000 bytes and a GiB is 1,073,741,824 bytes. Choose Data storage to convert between them.'],
      ['Can it convert cooking measurements?', 'Yes. Cooking measures covers cups, tablespoons, teaspoons, milliliters and more.'],
    ],
  },
  'currency-converter': {
    title: 'Currency Converter with Daily ECB Exchange Rates',
    desc: 'Convert USD, EUR, GBP, INR, JPY and about 30 currencies with daily European Central Bank reference rates. Works offline with saved rates, or use your own rate.',
    h1: 'Currency Converter',
    intro: 'OneForAll Currency Converter is a free online tool that converts between about 30 major currencies using the European Central Bank\'s daily reference exchange rates. It needs the internet to fetch the latest rates, saves them on your device so it keeps working offline, and also lets you convert with your own rate.',
    steps: [
      'Enter the Amount you want to convert.',
      'Pick the From and To currencies, or click the swap button.',
      'Read the converted amount, the rate both ways and a table of other currencies.',
      'To use a bank or card rate, choose My own rate and type it in.',
    ],
    about: [
      'Rates are the ECB reference rates, published on working days around 16:00 CET and fetched from the free frankfurter.dev service. The request asks only for the rate list: your amounts and chosen currencies are not sent. Rates are refreshed at most every six hours, and the date of the rates is shown above the result. Currencies include USD, EUR, GBP, INR, JPY, AUD, CAD, CHF, CNY, SGD and more.',
      'Under the main result you see 1 unit in each direction and your amount in every other supported currency. If the rates cannot be loaded, the last saved rates are used, and My own rate mode works with no connection at all.',
      'Reference rates are a fair mid-market guide for budgeting, invoices and travel planning. Banks, card companies and money transfer services add their own margin, so the rate you actually get will differ. Use My own rate to check a quote you were given.',
    ],
    faq: [
      ['Are the exchange rates live?', 'They are daily reference rates from the European Central Bank, updated once per working day, not live trading rates. The date of the rates is shown with the result.'],
      ['Does the currency converter work offline?', 'Yes, with the rates it last downloaded, which are saved on your device. You can also enter your own rate without any connection.'],
      ['Why is my bank\'s rate different?', 'Banks and card providers add a margin to the reference rate. Enter their rate in My own rate to see exactly what you will receive.'],
      ['Which currencies are supported?', 'About 30 currencies published by the ECB, including USD, EUR, GBP, INR, JPY, AUD, CAD, CHF, CNY and SGD.'],
    ],
  },
  'percentage-calculator': {
    title: 'Percentage Calculator: Percent Of, Change and Increase',
    desc: 'Free percentage calculator: X% of Y, what percent X is of Y, percentage change, increase or decrease, reverse percentages and fraction to percent.',
    h1: 'Percentage Calculator',
    intro: 'OneForAll Percentage Calculator is a free online tool with eight small calculators for every common percent question, in your browser. Find X% of a number, what percent one number is of another, the percentage change between two values, or the original price before a change, with the formula shown.',
    steps: [
      'Find the calculator that matches your question, such as What is X% of Y?.',
      'Type the two numbers into its fields.',
      'Read the answer and the formula below, and copy the result if you need it.',
    ],
    about: [
      'The eight calculators are: what is X% of Y, X is what percent of Y, percentage change from one value to another, increase or decrease a number by a percent, X is Y% of what (the whole from a part), the original value before a percent change, the percentage difference between two numbers, and fraction to percent with the decimal value.',
      'Every answer updates as you type and comes with the formula, for example 15 / 100 x 80 = 12, so you can check the math or show your working. Percentage change shows whether it is an increase or decrease and the difference, and division by zero is caught with a clear message.',
      'Use it for discounts, tips, exam scores, salary raises, price increases, sales growth, interest and statistics homework. For example, to find a price before 18% tax, enter the final price in Original value before a change. All calculations run in your browser.',
    ],
    faq: [
      ['How do I calculate a percentage of a number?', 'Use What is X% of Y?. For example, 15% of 80 is 15 / 100 x 80 = 12.'],
      ['How do I calculate percentage change?', 'Use Percentage change. It divides the difference by the starting value and multiplies by 100, so 50 to 75 is a 50% increase.'],
      ['How do I find the original price before a percent increase?', 'Use Original value before a change. Enter the final value and the percent, and it divides by 1 plus the percent.'],
      ['What is the difference between percentage change and percentage difference?', 'Percentage change compares a new value to an old one. Percentage difference compares two values to their average, with no direction.'],
    ],
  },
  'age-calculator': {
    title: 'Age Calculator: Exact Age in Years, Months and Days',
    desc: 'Calculate your exact age in years, months and days from your date of birth. See your next birthday, the weekday you were born, total days and zodiac sign.',
    h1: 'Age Calculator',
    intro: 'OneForAll Age Calculator is a free online tool that works out your exact age in years, months and days from your date of birth, in your browser. It also shows how many days until your next birthday, the day of the week you were born, and your age in weeks, days, hours and seconds.',
    steps: [
      'Enter your Date of birth.',
      'Leave Age on this date as today, or pick another date.',
      'Read your age, next birthday and the weekday you were born.',
      'Scroll down to see the same age in months, weeks, days, hours, minutes and seconds.',
    ],
    about: [
      'The result shows age as years, months and days, the date of the next birthday, how many days until then and which age you will turn. Below that you get the total in months, weeks, days, hours, minutes and seconds, your zodiac sign, and whether you were born in a leap year.',
      'Changing the Age on this date field lets you find how old someone was or will be on a specific day, for example for an exam age limit, a job application, a retirement date or a school admission cutoff. People born on 29 February have their birthday counted on 28 February in years without a leap day.',
      'The calculation uses calendar dates only, with no time zones involved, so the result is the same wherever you are. Your date of birth is not stored or sent anywhere.',
    ],
    faq: [
      ['How do I calculate my exact age?', 'Enter your date of birth. The calculator shows your age in years, months and days as of today, or any date you choose.'],
      ['How old was I on a specific date?', 'Change Age on this date to that day, and the age is calculated for it.'],
      ['How many days old am I?', 'The total number of days you have lived is shown under The same age in other units, along with weeks, hours and seconds.'],
    ],
  },
  'date-calculator': {
    title: 'Date Calculator: Days Between Dates and Add Days',
    desc: 'Count the days between two dates, add or subtract days, weeks, months or years, count working days with holidays, and find ISO week numbers. Free online.',
    h1: 'Date Calculator',
    intro: 'OneForAll Date Calculator is a free online tool that counts the days between two dates, adds or subtracts days, weeks, months or years from a date, and counts working days, in your browser. It also gives the ISO week number, day of the year and other facts for any date.',
    steps: [
      'Choose Days between dates, Add or subtract, or Week number and date facts.',
      'Pick the Start date and End date, or a date and the amount to add or subtract.',
      'Tick Count working days only or Count the end date too (inclusive) if needed.',
      'Read the result in days, weeks, months and years.',
    ],
    about: [
      'Days between dates shows the gap in days, weeks and days, years, months and days, and in total months, hours and minutes. With working days on, you choose which days off each week (for example Saturday and Sunday) and add holidays to skip as YYYY-MM-DD dates, and the tool shows working days and days off separately.',
      'Add or subtract finds a deadline such as 90 days from today or 6 months before a date, and can count working days only. The date facts view gives the day of the week, ISO 8601 week number, quarter, day of the year, days in the month, leap year, Unix time and how far the date is from today.',
      'Use it for project deadlines, notice periods, visa stays, pregnancy and due dates, countdowns and payroll. Dates from year 1 to 9999 are supported, and everything is calculated in your browser.',
    ],
    faq: [
      ['How many days are there between two dates?', 'Choose Days between dates and pick both dates. Tick Count the end date too if both the first and last day should count.'],
      ['How do I count business days between two dates?', 'Tick Count working days only, choose your days off each week, and list any holidays to skip.'],
      ['What date is 90 days from today?', 'Choose Add or subtract, keep today as the date and add 90 days. You can also add weeks, months or years.'],
      ['What week number is it?', 'Choose Week number and date facts. It shows the ISO 8601 week number for any date.'],
    ],
  },
  'time-zone-converter': {
    title: 'Time Zone Converter and Meeting Planner',
    desc: 'Convert a time between cities and time zones like IST, EST, PST, GMT and UTC, with daylight saving handled. Meeting planner finds hours that work for everyone.',
    h1: 'Time Zone Converter',
    intro: 'OneForAll Time Zone Converter is a free online tool that converts a date and time from one city or time zone to many others, in your browser. Daylight saving time is applied automatically, and a meeting planner shows which hours fall within working time in every place.',
    steps: [
      'Choose the Date and Time, or click Use current time.',
      'Pick the city or zone in This time is in.',
      'Search and add the other cities or time zones you want to compare.',
      'Check the Meeting planner for hours that suit everyone, then click Copy all times.',
    ],
    about: [
      'You can search by city name, IANA zone such as Asia/Kolkata or America/New_York, or common abbreviations like IST, EST, PST, GMT and UTC. Each added place shows the converted time and date, so it is clear when a time falls on the next or previous day. Cities can be reordered or removed.',
      'Daylight saving changes are taken from the time zone database built into your browser, for the exact date you choose, so a March or November meeting converts correctly. The meeting planner lists every hour of the day across all zones and highlights hours when every place is between 9 am and 6 pm.',
      'Remote teams use it to schedule calls, travelers check arrival times, and friends plan video chats across countries. Copy all times gives you a text list to paste into an invite. No data is sent anywhere.',
    ],
    faq: [
      ['How do I convert IST to EST?', 'Set the time and choose India (Asia/Kolkata) in This time is in, then add New York or EST. The converted time and date appear next to it.'],
      ['Does it handle daylight saving time?', 'Yes. Daylight saving is applied automatically for the date you pick, using your browser\'s time zone database.'],
      ['How do I find a meeting time across time zones?', 'Add every city, then look at the Meeting planner. Hours when all places are within 9 am to 6 pm are highlighted.'],
    ],
  },
  'loan-calculator': {
    title: 'Loan EMI Calculator with Amortization Schedule',
    desc: 'Calculate your loan EMI or monthly payment, total interest and a full amortization schedule. Add extra payments or a prepayment. Export as CSV or PDF.',
    h1: 'Loan and EMI Calculator',
    intro: 'OneForAll Loan / EMI Calculator is a free online tool that works out the monthly payment (EMI), total interest and full repayment schedule for a home, car, personal or student loan, in your browser. You can add extra payments to see how much interest and time you save.',
    steps: [
      'Enter the Loan amount, Interest rate (% per year) and the term in years or months.',
      'Choose how often you pay: weekly, every 2 weeks, monthly, quarterly or yearly.',
      'Optionally open Pay it off faster to add an extra payment every period or a one-off prepayment.',
      'Review the Amortization schedule and download it as CSV or PDF.',
    ],
    about: [
      'The result shows the payment per period, the number of payments, the total of all payments and the total interest. The amortization schedule splits every payment into principal and interest with the remaining balance, with dates from the first payment month you choose, and can be grouped by year.',
      'Interest is calculated per payment period on the remaining balance and rounded to the cent, the way lenders do. Extra payments every period and one-off prepayments shorten the loan, and the calculator shows how much interest they save and when the loan is paid off. Fees, insurance and taxes are not included.',
      'Use it to compare mortgage offers, plan a car loan, check a bank\'s EMI quote, or decide whether prepaying a home loan is worth it. Many currencies are available for display. The CSV opens in Excel or Google Sheets, and nothing you enter leaves your browser.',
    ],
    faq: [
      ['How is EMI calculated?', 'EMI = P x r x (1 + r)^n / ((1 + r)^n - 1), where P is the loan amount, r the interest rate per period and n the number of payments. The calculator does this for you and shows the schedule.'],
      ['How much interest will I save by prepaying my loan?', 'Add an extra payment or a one-off prepayment under Pay it off faster. The calculator shows the interest saved and the new payoff date.'],
      ['Can I download the amortization schedule?', 'Yes. Click CSV for a spreadsheet file or PDF for a printable schedule.'],
      ['Are fees and insurance included?', 'No. Only principal and interest are calculated. Add any fees from your lender separately.'],
    ],
  },
  'investment-calculator': {
    title: 'Compound Interest and SIP Calculator, Year by Year',
    desc: 'Free compound interest and SIP calculator. See how savings and monthly investments grow, with step-up, inflation-adjusted value, CAGR and a year-by-year table.',
    h1: 'Compound Interest and SIP Calculator',
    intro: 'OneForAll Compound Interest and SIP Calculator is a free online tool that projects how a lump sum and regular monthly investments grow with compound interest, in your browser. It shows the total invested, the growth earned, the value after inflation, and a year-by-year table you can download.',
    steps: [
      'Enter the Starting amount and any Regular contribution.',
      'Set the Expected return (% per year), the number of Years and how often it is Compounded.',
      'Optionally add Inflation and Raise contribution each year by (%) for a step-up SIP.',
      'Review the Year by year table and download it as CSV.',
    ],
    about: [
      'Compounding can be yearly, every 6 months, quarterly, monthly, daily or continuous, and contributions can be paid at the start of each period (SIP style) or the end. The result splits the ending value into total invested and growth, and with inflation set it shows the real value in current money. Up to 100 years can be projected.',
      'A second section works backwards: enter a starting value, an ending value and the years to get the compound annual growth rate (CAGR), plus the growth multiple. You can also find the time to double at a given rate, with the Rule of 72 estimate beside it, and the effective annual rate.',
      'Use it to plan a mutual fund SIP, a fixed or recurring deposit, retirement savings or a college fund. These are projections from a fixed rate; real investments rise and fall, and past returns do not predict future ones.',
    ],
    faq: [
      ['How does compound interest work?', 'Interest is added to your balance, and later interest is earned on that larger balance too. The year-by-year table shows this growth.'],
      ['How do I calculate SIP returns?', 'Enter your monthly amount as the Regular contribution, choose Start of each period (SIP style), and set the expected return and years.'],
      ['What is CAGR?', 'Compound annual growth rate is the steady yearly rate that turns a starting value into an ending value over a number of years. Use the CAGR and doubling time section to calculate it.'],
      ['Does it account for inflation?', 'Yes. Enter an inflation rate and the Real value column shows what the balance is worth after inflation.'],
    ],
  },
  'tax-discount-calculator': {
    title: 'GST Calculator, VAT and Discount Calculator',
    desc: 'Add or remove GST, VAT or sales tax from a price, split CGST and SGST, work out discounts and stacked discounts, and find margin and markup. Free online.',
    h1: 'GST, VAT and Discount Calculator',
    intro: 'OneForAll GST / VAT / Discount Calculator is a free online tool that adds tax to a net price or removes it from a total, works out sale prices after discounts, and calculates profit margin and markup, in your browser. GST results can be split into CGST and SGST or shown as IGST.',
    steps: [
      'Choose GST / VAT / sales tax, Discount, or Margin and markup.',
      'For tax, pick GST, VAT or Sales tax, then Add tax to a net price or Remove tax from a total.',
      'Enter the Amount and the Tax rate (%), or click a common rate.',
      'Read the net amount, tax and gross amount, and copy what you need.',
    ],
    about: [
      'Quick rate buttons cover common GST slabs (0.25, 3, 5, 12, 18 and 28%), VAT rates (5 to 25%) and US sales tax rates, and you can type any rate. For Indian GST, choose Within the state to split the tax into CGST and SGST, or Between states for IGST. Removing tax gives the pre-tax price from a tax-inclusive total.',
      'The discount calculator shows what you pay and what you save from an original price and a discount, with an optional extra discount (such as 20% plus 10% off) and tax added after the discount. The margin and markup section works from any two of cost, selling price, margin and markup, and shows the profit.',
      'Shop owners use it for invoices and price tags, freelancers for GST bills, and shoppers to check sale prices. Results are shown in your chosen currency. Everything is calculated in your browser.',
    ],
    faq: [
      ['How do I remove GST from a total price?', 'Choose Remove tax from a total, enter the price and the GST rate. The net amount is the total divided by 1 plus the rate, for example 118 / 1.18 = 100 at 18%.'],
      ['How is GST split into CGST and SGST?', 'For a sale within one state, the GST is split equally, so 18% GST is 9% CGST plus 9% SGST. Choose Within the state to see the split.'],
      ['How do I calculate two discounts in a row?', 'Enter the first discount and the Extra discount. The second is taken off the already reduced price, so 20% plus 10% is 28% off, not 30%.'],
      ['What is the difference between margin and markup?', 'Margin is profit divided by the selling price. Markup is profit divided by the cost. The same sale has a lower margin than markup.'],
    ],
  },
  'bmi-calculator': {
    title: 'BMI Calculator with BMR, Calories and Ideal Weight',
    desc: 'Calculate your BMI in metric or US units, plus BMR, daily calories to maintain or lose weight, ideal weight by four formulas and a body fat estimate. Free.',
    h1: 'BMI and Health Calculator',
    intro: 'OneForAll BMI and Health Calculator is a free online tool that calculates your body mass index, basal metabolic rate, daily calorie needs, ideal weight and an estimate of body fat, in your browser. It works in metric or US units and nothing you enter is stored or sent.',
    steps: [
      'Choose Metric or US / Imperial, and Male or Female.',
      'Enter your Age, Height and Weight, and pick your Activity level.',
      'Optionally add Neck, Waist and Hips measurements for a body fat estimate.',
      'Read your BMI, healthy weight range, calories and ideal weight below.',
    ],
    about: [
      'BMI is your weight in kg divided by your height in meters squared. The result shows your category on a scale (under 18.5 underweight, 18.5 to 24.9 healthy, 25 to 29.9 overweight, 30 and above obesity), the healthy weight range for your height, how much to gain or lose to reach it, BMI prime and the ponderal index.',
      'BMR uses the Mifflin-St Jeor formula, and calories to maintain weight multiply it by your activity level, with targets for slow loss, loss and gain. Ideal weight is given by the Devine, Robinson, Miller and Hamwi formulas, and body fat by the US Navy method when you add measurements, or estimated from BMI.',
      'These are general estimates from standard formulas. They do not account for muscle, build, pregnancy or medical conditions and are not medical advice. For children and teenagers under 20, BMI is judged with growth charts instead of the adult categories.',
    ],
    faq: [
      ['What is a healthy BMI?', 'For adults, a BMI of 18.5 to 24.9 is considered healthy. The calculator also shows the weight range that matches it for your height.'],
      ['How many calories should I eat to lose weight?', 'Enter your details and activity level. The calculator shows calories to maintain your weight and lower targets for losing about 0.25 or 0.5 kg a week.'],
      ['Can I use pounds and feet?', 'Yes. Choose US / Imperial to enter height in feet and inches and weight in pounds.'],
      ['Is BMI accurate for athletes?', 'Not always. BMI does not tell muscle from fat, so muscular people can show a high BMI. Add neck and waist measurements for a body fat estimate.'],
    ],
  },
  'scientific-calculator': {
    title: 'Scientific Calculator Online with History',
    desc: 'Free online scientific calculator with sin, cos, tan, logs, powers, roots, factorials, nCr, memory keys and history. Type with your keyboard or tap the keys.',
    h1: 'Scientific Calculator Online',
    intro: 'OneForAll Scientific Calculator is a free online calculator that runs in your browser, with trigonometry, logarithms, powers, roots, factorials and memory keys. You can type whole expressions like 2(3+4)^2 or sin 30 with your keyboard, and every result is kept in a history you can click to reuse.',
    steps: [
      'Type an expression, or tap the keys on screen.',
      'Choose Degrees, Radians or Gradians for trigonometry.',
      'Press Enter or = to calculate, and Esc to clear.',
      'Click any line in History to use that expression again.',
    ],
    about: [
      'Functions include sin, cos and tan and their inverses, hyperbolic functions, ln, log and log with any base, square root, cube root and any root, powers, 1/x, absolute value, factorial, nCr, mod and percent. Constants include pi, e, tau and phi, and Ans recalls the last answer. Memory keys MC, MR, M+ and M- work like a desk calculator.',
      'You can write natural math such as 2pi, 3(4+5), 5!, 10 mod 3, ncr(5,2), root(27,3) and log(8,2). In "200 + 10%" the percent is taken of the first number, giving 220. Tiny rounding leftovers are cleaned up, so sin(180) in degrees shows 0.',
      'The last 50 calculations and your angle setting are saved on your device, so they are still there next time. It suits homework, exam practice, engineering and physics problems, and quick everyday sums on a phone or computer. The keypad works with touch, and a copy button puts the result on your clipboard.',
    ],
    faq: [
      ['How do I switch between degrees and radians?', 'Choose Degrees, Radians or Gradians above the keypad. The choice is remembered for next time.'],
      ['Can I type with my keyboard?', 'Yes. Type the whole expression and press Enter to calculate or Esc to clear.'],
      ['Does it keep a history?', 'Yes. The last 50 calculations are saved in your browser. Click one to use it again.'],
      ['How do I calculate combinations?', 'Use nCr, for example ncr(5,2) gives 10.'],
    ],
  },
  'tip-split-calculator': {
    title: 'Tip Calculator and Bill Splitter for Groups',
    desc: 'Work out the tip and split a restaurant bill between any number of people, evenly or by shares. Add tax, round each share up, and every cent adds up. Free.',
    h1: 'Tip Calculator and Bill Split',
    intro: 'OneForAll Tip and Bill Split Calculator is a free online tool that works out the tip and splits a bill between any number of people, in your browser. Split evenly or give people different shares, add tax, and round the amounts so the totals still add up to the cent.',
    steps: [
      'Enter the Bill amount and choose the Tip (%).',
      'Add the Tax on the bill if it is not already included.',
      'Set the Number of people, or tick Split unevenly and give each person a share.',
      'Choose Rounding and read what each person pays.',
    ],
    about: [
      'The result shows the tip, the total with tip, the tip per person and what each person pays. You can choose whether the tip is calculated on the amount including tax. When the total does not divide evenly, the shares differ by one cent so that they add up exactly to the bill.',
      'Split unevenly lets you give each person a share, for example 2 for someone paying double or 0 for a guest who is treated. Rounding can be off, round each share up, or round the total up.',
      'Use it at restaurants, bars and cafes, for group trips, shared taxis or house bills. Currency formatting follows the currency you pick. It works on any phone browser, and nothing you enter is stored or sent.',
    ],
    faq: [
      ['How do I split a bill with a tip?', 'Enter the bill, the tip percent and the number of people. The calculator shows what each person pays, including their part of the tip.'],
      ['Can I split a bill unevenly?', 'Yes. Tick Split unevenly and give each person a share, such as 2 for paying double or 0 for a guest.'],
      ['Should the tip be on the amount before or after tax?', 'It is your choice. Tick Tip on the amount including tax to tip on the total, or leave it off to tip on the pre-tax amount.'],
    ],
  },
  'aspect-ratio-calculator': {
    title: 'Aspect Ratio Calculator: 16:9, 4:3 and Resize',
    desc: 'Find the aspect ratio of any size, fill in a missing width or height, and resize while keeping proportions. Presets for 16:9, 9:16, 4:5, 1:1 and more. Free.',
    h1: 'Aspect Ratio Calculator',
    intro: 'OneForAll Aspect Ratio Calculator is a free online tool that finds the ratio of any width and height, fills in a missing dimension, and scales sizes while keeping the same proportions, in your browser. It also names the closest standard ratio, such as 16:9 or 4:3, and where it is used.',
    steps: [
      'Enter a Width and a Height, or pick a standard ratio.',
      'Read the simplified Aspect ratio, decimal value and the Closest standard ratio.',
      'Under Resize keeping the ratio, type a New width or New height and the other is filled in.',
      'Optionally enter a Screen diagonal to get pixel density and physical size.',
    ],
    about: [
      'Standard ratios include 16:9 (HD video, YouTube, most screens), 9:16 (Reels, Shorts, TikTok, Stories), 4:5 (Instagram portrait post), 1:1 (square posts and profile pictures), 4:3 (classic photo and TV), 3:2 (DSLR photos and 6x4 prints), 2:3 (portrait photo and Pinterest), 21:9 (ultrawide monitors) and more, including ISO paper and link preview sizes.',
      'For each size you also get the orientation, total pixels and megapixels. Enter a screen diagonal in inches to see pixel density (PPI) and the physical width and height of the display. Other presets cover 5:4 for 10x8 prints, 1.91:1 for link previews and Facebook ads, and 2.39:1 for anamorphic widescreen film.',
      'Video editors, photographers, designers and developers use it to crop and export for social media, size images for websites, or check if a monitor is 16:9 or 16:10. Fractional pixels are shown to two decimals; round to whole pixels, and even numbers for video, when you export.',
    ],
    faq: [
      ['How do I calculate aspect ratio?', 'Enter the width and height. The calculator divides both by their greatest common divisor, so 1920 x 1080 becomes 16:9.'],
      ['What is the height for a 16:9 image 1280 pixels wide?', 'It is 720 pixels. Use Resize keeping the ratio, type 1280 as the new width and the height is filled in.'],
      ['What aspect ratio should I use for Instagram and TikTok?', 'Instagram portrait posts use 4:5, square posts 1:1, and Reels, Stories, TikTok and Shorts use 9:16.'],
    ],
  },
  'number-converter': {
    title: 'Number to Words Converter and Roman Numerals',
    desc: 'Convert numbers to words for cheques in dollars, rupees and more, with lakh and crore or million and billion. Convert numbers to Roman numerals and back. Free.',
    h1: 'Number to Words Converter',
    intro: 'OneForAll Number to Words and Roman Numerals is a free online converter that writes any number in English words, including cheque and currency wording, and converts numbers to Roman numerals and back, in your browser. It supports both the international and the Indian lakh and crore systems.',
    steps: [
      'Type a number into Number to words.',
      'Choose the Numbering system, Letter case and whether to use "and".',
      'For cheques, pick the Currency for cheques and how cents are written, then copy the words.',
      'For Roman numerals, type a number or a numeral like MCMXCIV in the Roman numerals section.',
    ],
    about: [
      'Number to words handles whole numbers up to 66 digits, decimals, negatives and forms like 1.5e6. You get the words, the ordinal form (such as twenty-first) and the grouped digits. The numbering system can be International (million, billion) or Indian (lakh, crore), and letter case can be sentence, Title Case or UPPER.',
      'Cheque wording writes an amount the way banks expect, for example "One thousand two hundred dollars and fifty cents" or with a fraction like "and 50/100". Several currencies are available, including dollars, euros, rupees, dirhams, taka and rand.',
      'Roman numerals cover 1 to 3,999,999, using an overline (typed as an underscore, so _X = 10,000) for 4,000 and above. Invalid numerals like IIII are explained. Use it for cheques, invoices, legal documents, clock faces, movie years and homework.',
    ],
    faq: [
      ['How do I write a number in words on a cheque?', 'Type the amount, choose your currency under Currency for cheques, and copy the cheque wording. Cents can be written in words or as a fraction like 50/100.'],
      ['Can it write numbers in lakh and crore?', 'Yes. Choose Indian (lakh, crore) as the numbering system, so 1500000 becomes fifteen lakh.'],
      ['How do I convert Roman numerals to numbers?', 'Type the numeral, such as MCMXCIV, in the Roman numerals section and the number 1994 is shown.'],
      ['What is the largest Roman numeral?', 'With standard letters the largest is 3,999 (MMMCMXCIX). Using overlined letters, the converter goes up to 3,999,999.'],
    ],
  },
  'random-generator': {
    title: 'Random Number Generator, Dice Roller and Name Picker',
    desc: 'Generate random numbers in any range, roll dice with notation like 2d6+3, flip coins, pick winners from a list, shuffle names or make teams. Fair and free.',
    h1: 'Random Number Generator',
    intro: 'OneForAll Random Number, Dice and Picker is a free online tool that generates random numbers, rolls dice, flips coins, picks winners from a list and splits names into teams, in your browser. Results come from your browser\'s cryptographic random generator and are sampled without bias.',
    steps: [
      'Choose Numbers, Dice, Coin flip or Names and lists.',
      'Set the range and how many, the dice to roll, or paste your list of names.',
      'Tick options like No repeats or Sort the results.',
      'Press Generate, Roll, Flip, Pick winners, Shuffle or Make teams.',
    ],
    about: [
      'Numbers mode picks up to 10,000 whole or decimal numbers between a lowest and highest value, with an option for no repeats, so it works for lottery numbers and raffle tickets. Dice mode understands standard notation such as d20, 2d6+3, 4d6kh3 to keep the highest three, and d% for percentile dice, and keeps earlier rolls.',
      'Coin flip tosses from 1 to 10,000 coins and counts heads and tails. Names and lists takes one item per line or comma separated, then picks any number of winners, shuffles the whole list, or divides it into teams.',
      'Teachers use it to call on students, streamers and shops run giveaways, gamers roll dice for tabletop games, and groups split into teams. Nothing is sent anywhere, so a result cannot be checked by someone else; share a screenshot or recording if you need proof.',
    ],
    faq: [
      ['Is this random number generator truly random?', 'It uses your browser\'s cryptographic random generator (crypto.getRandomValues) and unbiased sampling, which is suitable for games, draws and giveaways.'],
      ['How do I pick a random winner from a list?', 'Choose Names and lists, paste one name per line, set How many to pick and click Pick winners.'],
      ['Can I generate numbers without repeats?', 'Yes. Tick No repeats (every number different) in Numbers mode.'],
      ['What dice notation is supported?', 'Standard notation such as d20, 2d6+3, 4d6kh3, 2d8 + 1d4 - 1 and d%.'],
    ],
  },
  'grade-calculator': {
    title: 'GPA Calculator, CGPA to Percentage and Final Grade',
    desc: 'Calculate GPA and CGPA on 4.0, 4.3 or 10-point scales, weighted grades, the score you need on your final exam, and convert CGPA or marks to a percentage.',
    h1: 'GPA and Grade Calculator',
    intro: 'OneForAll GPA and Grade Calculator is a free online tool for students that calculates GPA and cumulative GPA, weighted course grades and the final exam score you need, and converts CGPA or marks to a percentage, in your browser. It supports US 4.0 and 4.3 scales and the 10-point system.',
    steps: [
      'Choose GPA / CGPA, Weighted grade and final exam, or Percentage.',
      'For GPA, pick the Grading scale, add each course with its grade and credits, and click Add course for more.',
      'For a final exam, add each item with its Score (%) and Weight (%) and enter the Grade I want overall (%).',
      'For conversions, enter your CGPA and multiplier, or marks obtained and total marks.',
    ],
    about: [
      'The GPA calculator uses grade points times credits divided by total credits. Scales are US 4.0 (A = 4.0), US 4.3 (A+ = 4.3), 10-point (O = 10), or grade points entered directly. Add your current cumulative GPA and credits completed so far to get the new cumulative GPA.',
      'The weighted grade section totals items like homework, midterm and project by their weights, shows the weight still to come, and tells you the score needed on the rest to reach your target, plus your grade if you score 0% or 100%. It warns when weights add up to more than 100%.',
      'CGPA to percentage multiplies by a chosen factor: CBSE uses 9.5, while many universities use 10 or their own formula, so check your marksheet. Marks to percentage converts marks obtained out of total marks. Your entries stay in your browser.',
    ],
    faq: [
      ['How do I calculate my GPA?', 'Add each course with its grade and credits. GPA is the sum of grade points times credits divided by the total credits.'],
      ['How do I convert CGPA to percentage?', 'Enter your CGPA and the multiplier. CBSE uses CGPA x 9.5; many universities use 10 or their own formula.'],
      ['What score do I need on my final exam?', 'Use Weighted grade and final exam. Enter your scores so far with their weights and the grade you want, and it shows the score needed on the rest.'],
    ],
  },
  'timer-stopwatch': {
    title: 'Online Timer, Stopwatch with Laps and Pomodoro Timer',
    desc: 'Free online countdown timer with sound and notification alerts, a stopwatch with lap times and CSV export, and a Pomodoro focus timer with custom breaks.',
    h1: 'Online Timer and Stopwatch',
    intro: 'OneForAll Timer, Stopwatch and Pomodoro is a free online clock that runs in your browser, with a countdown timer, a stopwatch with laps, and a Pomodoro focus timer. It can play a sound and show a notification when time is up, and the time shows in the browser tab title.',
    steps: [
      'Choose Timer, Stopwatch or Pomodoro.',
      'For the timer, set Hours, Minutes and Seconds; for Pomodoro, set Focus, Short break and Long break minutes.',
      'Press Play to start, then Pause, Resume or Reset as needed.',
      'Tick Play a sound or Show a notification when time is up.',
    ],
    about: [
      'The countdown timer works for cooking, workouts, exams and presentations. When it ends, it can beep and send a desktop notification, so you notice even if the tab is in the background. The remaining time also appears in the tab title.',
      'The stopwatch records laps, marks the quickest and slowest lap, and lets you download the lap table as a CSV file for running, swimming or timing tasks. The Pomodoro timer alternates focus sessions and short breaks, with a long break after the number of sessions you choose, using the popular 25 and 5 minute rhythm or your own settings.',
      'Notifications need your permission, and if they are blocked in your browser settings the tool tells you. Keep the page open while the timer runs. Your settings are saved on your device.',
    ],
    faq: [
      ['Does the timer keep running if I switch tabs?', 'Yes. Keep the page open and the timer keeps counting; it can play a sound and show a notification when time is up.'],
      ['Can I record lap times?', 'Yes. Use Lap in Stopwatch mode. The quickest and slowest laps are marked, and you can download the laps as CSV.'],
      ['How does the Pomodoro timer work?', 'It runs a focus session, then a short break, and after a set number of sessions a long break. You choose the length of each.'],
    ],
  },
  'salary-calculator': {
    "title": "CTC to In-Hand Salary Calculator India (FY 2026-27)",
    "desc": "Free CTC to in-hand salary calculator for India: salary breakup, PF, professional tax and income tax under the new and old regimes for FY 2026-27.",
    "h1": "CTC to In-Hand Salary Calculator",
    "intro": "OneForAll CTC to In-Hand Salary Calculator turns the annual CTC in an Indian offer letter into the salary that reaches your bank each month. It splits the CTC into basic pay, HRA and special allowance, takes off PF, professional tax and income tax, and compares the new and old tax regimes for FY 2026-27.",
    "steps": [
      "Enter your annual CTC and any variable pay or bonus included in it.",
      "Set basic pay as a % of fixed CTC, HRA as a % of basic, and how PF is calculated.",
      "Add professional tax for your state and, for the old regime, rent, 80C, 80D, NPS and home loan interest.",
      "Read the monthly in-hand salary, the regime that costs less tax, and the full breakup. Copy it or download a CSV."
    ],
    "about": [
      "CTC (cost to company) includes money you never receive as salary: the employer PF contribution, gratuity and variable pay. This calculator removes those first to get your gross salary, then subtracts your own PF contribution, professional tax, other deductions and income tax (TDS) to show the in-hand amount for each month. Bonus is shown separately with the tax on it.",
      "Tax uses the FY 2026-27 rules: new regime slabs in steps of 4 lakh from 5% to 30%, a 75,000 standard deduction, and the Section 87A rebate that makes taxable income up to 12 lakh tax free, with marginal relief just above it. The old regime uses the 50,000 standard deduction, HRA exemption, 80C (with your PF), 80D, 80CCD(1B) and home loan interest. Both include 4% cess and surcharge.",
      "Your figures stay in your browser and are remembered for your next visit, so you can try different basic pay, PF or rent values and compare. Payroll at your company may round differently, add reimbursements or spread bonus tax another way, so use the result as a close estimate."
    ],
    "faq": [
      [
        "What is the in-hand salary for 12 lakh CTC?",
        "With basic at 50% of CTC, 12% PF on full basic and 2,400 professional tax, in-hand pay is about 87,800 a month under the new regime, which has no tax at that level. Changing basic % or PF changes the figure."
      ],
      [
        "Which tax regime is better for me?",
        "The calculator works out both and shows the one with less tax. The old regime usually wins only with large deductions such as HRA on high rent, full 80C, health insurance and home loan interest."
      ],
      [
        "Is income up to 12 lakh tax free in the new regime?",
        "Yes, for FY 2026-27, when taxable income after the 75,000 standard deduction is up to 12 lakh, the Section 87A rebate cancels the tax. For a salaried person that means a salary of up to 12.75 lakh."
      ],
      [
        "Why is my in-hand pay lower than CTC divided by 12?",
        "CTC includes the employer PF share, gratuity and variable pay, which are not paid monthly. Your own PF share, professional tax and income tax are then deducted from the gross salary."
      ]
    ]
  },
  'salary-hike-calculator': {
    "title": "Salary Hike Calculator: New Salary and Hike % Online",
    "desc": "Free salary hike calculator: work out a new salary from a hike %, the hike % of a job offer, the real raise after inflation and salary growth over years.",
    "h1": "Salary Hike Calculator",
    "intro": "OneForAll Salary Hike Calculator shows what an appraisal or job offer really means. Enter your current salary and a hike percentage to get the new yearly and monthly salary, or enter a new offer to get the hike percentage, then see the real raise after inflation and how the salary grows over the next years.",
    "steps": [
      "Choose whether you know the hike % or the new salary.",
      "Enter your current salary as a yearly or monthly figure and pick a currency.",
      "Enter the hike % (or the offer) and an inflation rate.",
      "Read the new salary, the increase per month and per year, the real hike and the projection table."
    ],
    "about": [
      "The hike percentage is the new salary divided by the current salary, minus one. A 10% hike on 10 lakh gives 11 lakh a year, about 8,333 more each month. Going the other way, an offer of 13.5 lakh against a current 10 lakh is a 35% hike, a useful number when you negotiate or compare offers.",
      "Inflation reduces what a raise is worth. The real hike is (1 + hike) divided by (1 + inflation), minus one, so a 10% raise with 5% inflation is a real raise of about 4.76%. If the hike is below inflation, the calculator warns that your pay buys less than before.",
      "The projection shows the salary for each year if the same hike repeats, with a column in today's money when you set inflation, and the total growth over the period. Work with yearly or monthly figures in any currency. Nothing you type leaves your browser."
    ],
    "faq": [
      [
        "How do I calculate a salary hike percentage?",
        "Subtract the current salary from the new salary, divide by the current salary and multiply by 100. For example, from 50,000 to 60,000 a month is (60,000 - 50,000) / 50,000 x 100 = 20%."
      ],
      [
        "How do I calculate my new salary after a hike?",
        "Multiply the current salary by 1 plus the hike divided by 100. A 12% hike on 8,00,000 gives 8,00,000 x 1.12 = 8,96,000."
      ],
      [
        "What is a real salary hike?",
        "It is the raise after inflation. With a 6% hike and 6% inflation the real hike is zero: your salary keeps pace with prices but buys nothing more."
      ],
      [
        "Does the hike apply to CTC or in-hand salary?",
        "Hikes are usually quoted on CTC. To see the in-hand effect in India, put the new CTC into the CTC to In-Hand Salary Calculator."
      ]
    ]
  },
  'meeting-planner': {
    "title": "Meeting Planner Across Time Zones: Find Overlap Hours",
    "desc": "Free meeting planner for time zones: compare up to 10 cities, see overlapping working hours, pick a time that suits everyone and get a calendar invite (.ics).",
    "h1": "Meeting Planner for Time Zones",
    "intro": "OneForAll Meeting Planner finds a meeting time that works for people in different countries. Add up to 10 cities or time zones and pick a date, and it shows each hour side by side, marks working hours, evenings and nights, and highlights the hours when everyone is at work.",
    "steps": [
      "Add the cities or time zones of everyone in the meeting. Your own zone is added first.",
      "Pick the date and, if needed, change the working hours.",
      "Read the shared working hours above the grid, or click any hour to select it.",
      "Choose the meeting length, then copy the times for each city or download a calendar file (.ics)."
    ],
    "about": [
      "Remote and global teams lose time working out who is awake when. The planner shows a 24-hour grid for the chosen date with one row per location. Every cell is calculated from the time zone rules in your browser, so daylight saving changes and half-hour zones such as India, Nepal and parts of Australia are always correct, and weekend days are marked.",
      "When all locations share working hours, the planner names the shared window, for example 15:00-18:00 IST and 09:30-12:30 GMT. When no hour suits everyone, it shows the hours that suit the most people. Selecting a time lists the local date and time in each city, with next day and previous day labels.",
      "The .ics file adds the meeting to Google Calendar, Outlook or Apple Calendar in each person's own time, and Copy text gives a plain list of local times to paste into chat or email. Your list of cities and your working hours are remembered in your browser."
    ],
    "faq": [
      [
        "How do I find a meeting time for India, UK and US teams?",
        "Add Kolkata (or any Indian city), London and New York. India and the US East Coast barely overlap in normal working hours, so the planner shows the hours when two of the three are at work, usually India evening and US morning."
      ],
      [
        "Does it handle daylight saving time?",
        "Yes. Each hour is converted with the time zone rules for that exact date, so the gap between cities changes correctly in March and November, including the weeks when the US and Europe change on different dates."
      ],
      [
        "Can I send the meeting as a calendar invite?",
        "Yes. Download the .ics file and open it, or import it into your calendar. The start and end are stored in UTC, so every attendee sees their own local time."
      ],
      [
        "Can I change working hours?",
        "Yes. The default is 09:00 to 18:00. Change it once and it applies to every location."
      ]
    ]
  },
  'business-calculator': {
    "title": "Business Calculator: Break-even, ROI and Freelance Rate",
    "desc": "Free business calculator for break-even point, ROI with annualised return, flat or tiered commission, freelance hourly rate, unit price and inflation.",
    "h1": "Business Calculator",
    "intro": "OneForAll Business Calculator is a free online tool with six small business calculators in one place: break-even, ROI, commission, freelance rate, unit price and inflation. It runs in your browser, shows a clear message instead of a broken number when the inputs do not work, and remembers your last values on your device.",
    "steps": [
      "Pick a tab: Break-even, ROI, Commission, Freelance rate, Unit price or Inflation.",
      "Choose a currency, or No symbol for plain numbers.",
      "Fill in the fields. Optional ones, like target profit or the period in years, add extra results.",
      "Read the result and use the copy buttons next to the key figures."
    ],
    "about": [
      "Break-even divides fixed costs by the contribution margin (price minus variable cost per unit) and shows break-even units, break-even revenue, the margin as an amount and a percent, the units needed for a target profit, and a table of profit at several sales volumes. ROI shows the percent return, net profit and money multiple, plus an annualised rate like CAGR when you enter a period.",
      "Commission works with a flat rate or with tiers that apply like tax slabs, so each rate covers only its part of the sale, with a tier-by-tier breakdown and optional base pay. Freelance rate turns a yearly take-home income, business costs, tax rate, billable hours and weeks off into an hourly, day (8 hours) and monthly rate.",
      "Unit price compares 2 to 6 products by price per kg, per litre or per piece, converting mg, g, kg, oz, lb, ml, cl, l, US fl oz, pieces and dozens, and highlights the cheapest. Inflation shows the future cost of the same thing and today's value of a future amount, with the Rule of 72 and the exact doubling time."
    ],
    "faq": [
      [
        "How do you calculate the break-even point?",
        "Divide fixed costs by price per unit minus variable cost per unit. With fixed costs of 100,000, a price of 500 and a variable cost of 300, you break even at 500 units, or 250,000 in revenue."
      ],
      [
        "What is annualised ROI?",
        "It is the steady yearly rate that turns the amount invested into the amount returned over the period, worked out as (returned / invested) ^ (1 / years) - 1. A 50% return over 2 years is about 22.47% a year."
      ],
      [
        "How does tiered commission work?",
        "Each rate applies only to the part of the sale inside its tier, like tax slabs. With 5% up to 10,000, 7.5% up to 50,000 and 10% above, a sale of 80,000 earns 6,500."
      ],
      [
        "How should I set my freelance hourly rate?",
        "Add the tax on your target income and your yearly business costs, then divide by the hours you can actually bill in a year. The calculator does this and also shows a day rate and a monthly figure."
      ],
      [
        "Is my data sent anywhere?",
        "No. All the maths runs in your browser and your last inputs are saved only on your device."
      ]
    ]
  },
  'marketing-calculator': {
    "title": "Marketing and Ad Metrics Calculator: CPM, CPC, ROAS",
    "desc": "Work out CPM, CPC, CTR, conversion rate, CPA, ROAS, ROI and profit from your ad numbers, or plan the clicks, impressions and budget a goal needs.",
    "h1": "Marketing and Ad Metrics Calculator",
    "intro": "OneForAll Marketing and Ad Metrics Calculator is a free online tool that works out every ad metric your numbers allow, from CPM and CPC to ROAS and ROI. Enter any of spend, impressions, clicks, conversions and revenue, plan a campaign budget backwards from a goal, or read a plain-English reference of each formula.",
    "steps": [
      "On the Metrics tab, enter the numbers you have: spend, impressions, clicks, conversions and revenue.",
      "Read each metric. Ones that cannot be worked out say which inputs they need.",
      "On Plan backwards, enter a target number of conversions or a revenue target, your expected CTR, conversion rate and CPC or CPM.",
      "Read the budget, clicks and impressions needed, and copy the figures you want."
    ],
    "about": [
      "The Metrics tab computes ten figures: CPM (cost per 1,000 impressions), CPC, CTR, conversion rate, CPA or CAC, ROAS shown as a multiple and a percent, revenue per click, average order value, profit (revenue minus spend) and ROI. Leave any box empty and only the metrics that need it are skipped, with a note naming the missing inputs.",
      "Plan backwards starts from a goal. A revenue target is divided by the average order value to get conversions, conversions are divided by the conversion rate to get clicks, and clicks by the CTR to get impressions. The budget then comes from your CPC or CPM, with the CPA, expected revenue and ROAS shown too.",
      "The Reference tab lists each metric with its formula and what it means in plain English, which helps when reading reports from ad platforms or explaining results to a client. Everything runs in your browser, the last inputs are remembered on your device, and you can pick the currency symbol to show."
    ],
    "faq": [
      [
        "How is ROAS calculated?",
        "ROAS is revenue divided by ad spend. 5,000 of revenue from 1,000 of spend is a ROAS of 5x, or 500%."
      ],
      [
        "What is the difference between ROAS and ROI?",
        "ROAS compares revenue to spend, while ROI compares profit to spend. A ROAS of 5x is an ROI of 400%, because the profit is revenue minus spend."
      ],
      [
        "How do I calculate CPM?",
        "Divide spend by impressions and multiply by 1,000. Spending 1,000 for 200,000 impressions is a CPM of 5."
      ],
      [
        "How much budget do I need for 100 conversions?",
        "It depends on your rates. With a 2% conversion rate you need 5,000 clicks; at a 1% CTR that is 500,000 impressions, and at a CPC of 0.50 the budget is 2,500. Plan backwards does this for your own numbers."
      ]
    ]
  },
};
