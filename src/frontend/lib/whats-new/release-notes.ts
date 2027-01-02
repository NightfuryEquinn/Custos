/** Glyph names available on the shared Icon component. */
type HighlightIcon =
  | "calendar"
  | "wallet"
  | "bell"
  | "insights"
  | "calculator"
  | "shield"
  | "download"
  | "sparkle"
  | "info"
  | "budget"
  | "piggy"
  | "capital"
  | "car"
  | "list"
  | "daily"
  | "quest"
  | "tags"
  | "meals"
  | "exercise"
  | "progress"
  | "wifi-on";

export type ReleaseHighlight = {
  icon: HighlightIcon;
  title: string;
  body: string;
};

export type ReleaseNotes = {
  version: string;
  date: string;
  lead: string;
  highlights: ReleaseHighlight[];
};

/**
 * Changelog shown by the What's New modal, newest first. Adding a release
 * means prepending an entry and bumping APP_VERSION in @/lib/version, which
 * re-announces the popup to every device that has not seen that version.
 */
export const RELEASE_NOTES: ReleaseNotes[] = [
  {
    version: "11.8.1",
    date: "January 2027",
    lead: "See more food results, and only the dates your routines cover.",
    highlights: [
      {
        icon: "meals",
        title: "More Food Results",
        body: "Searching Open Food Facts used to stop at 8 foods. Tap Show more results under the list to load the next 8.",
      },
      {
        icon: "daily",
        title: "Activity Starts With Your Routines",
        body: "In Routine, Activity now offers dates from the day your first routine began. Earlier days had nothing to show.",
      },
    ],
  },
  {
    version: "11.8.0",
    date: "January 2027",
    lead: "Daily is now Routine, with room for what you do every two weeks or once a month.",
    highlights: [
      {
        icon: "bell",
        title: "Meal and Workout Reminders Have Stopped",
        body: "Routine now does all workout reminders, so one workout no longer sends two. To keep a workout reminder, open Exercise, choose Templates, then Add to Routine. Meal plans no longer remind you either. For a meal, add a routine at the time you want.",
      },
      {
        icon: "daily",
        title: "Daily Is Now Routine",
        body: "Routines can repeat biweekly or monthly too. Tick them on any day of their two weeks or month. Your history, points and streaks are unchanged.",
      },
      {
        icon: "calendar",
        title: "Pick the Reminder Day",
        body: "Weekly routines no longer have to remind you on Monday. Choose the weekday, or the day of the month. Routines you already have stay on Monday until you change them.",
      },
      {
        icon: "exercise",
        title: "One Workout, Every Routine",
        body: "When two routines share a workout template, ticking one that logs the workout now ticks the other as well.",
      },
      {
        icon: "meals",
        title: "Meal Plans",
        body: "Meal templates are now called meal plans, so they are not mistaken for workout templates.",
      },
      {
        icon: "shield",
        title: "Updated Health Notice",
        body: "With meal and workout reminders gone, the server can read less about your health data. The notice now says so, and asks you to agree again. Your entries are kept.",
      },
    ],
  },
  {
    version: "11.7.0",
    date: "January 2027",
    lead: "Saved Foods in the order you like, and a fairer body measure if you lift weights.",
    highlights: [
      {
        icon: "meals",
        title: "Sort Your Saved Foods",
        body: "See 25 foods to a page, by recently eaten, name or date added. Search still looks through all of them, and your choice is remembered on this device.",
      },
      {
        icon: "exercise",
        title: "For People Who Lift",
        body: "BMI counts muscle as extra weight. Tick I lift weights regularly in Body Profile to see waist to height, body fat and muscle instead. All you need is a tape measure. Your targets stay the same.",
      },
      {
        icon: "shield",
        title: "Health Notice Updated",
        body: "It now covers waist, neck, hips and body fat, so you will be asked to agree once more. Nothing you logged is lost.",
      },
    ],
  },
  {
    version: "11.6.1",
    date: "January 2027",
    lead: "Nudges now earn points on the way to your goal.",
    highlights: [
      {
        icon: "bell",
        title: "Points Along the Way",
        body: "A nudge earns 5 points at 25%, 50% and 75% of its goal, then 10 at 100%. Small goals have fewer steps. Past days count too, so your level may go up.",
      },
    ],
  },
  {
    version: "11.6.0",
    date: "January 2027",
    lead: "The same search, dates and folds on every page, with safer notifications and less to download.",
    highlights: [
      {
        icon: "daily",
        title: "Any Dates in Daily Activity",
        body: "Activity now has the same date button as your health graphs. Tap a length or pick two days. Each routine folds, so a long time stays easy to read.",
      },
      {
        icon: "list",
        title: "The Same Controls Everywhere",
        body: "Every search box has a cross that clears it. To-Do lists use the same plain tabs as other pages, and dates read the same on every page.",
      },
      {
        icon: "bell",
        title: "Signing Out Stops Notifications",
        body: "Sign out, or remove a device, and that device gets no more notifications. After signing in again, turn them on in Preferences.",
      },
      {
        icon: "shield",
        title: "More Reliable Reminders",
        body: "An event with a very long or mistyped end date can no longer hold up reminders.",
      },
      {
        icon: "wifi-on",
        title: "Less to Download",
        body: "Installing takes less than half the data. Your transactions load once, and ticking a habit no longer loads them again. The diagrams in Transparency need internet the first time.",
      },
    ],
  },
  {
    version: "11.5.0",
    date: "January 2027",
    lead: "Choose any dates on your health graphs, and find your foods on their own page.",
    highlights: [
      {
        icon: "calendar",
        title: "Any Dates You Like",
        body: "Meals, Exercise, Weight and Progress each have a date button. Tap 7 days, 4 weeks, 12 weeks or 12 months, or pick two days on the calendar.",
      },
      {
        icon: "meals",
        title: "Saved Foods",
        body: "Your foods have their own page under Health. Search or scan to find one, tap it to edit, or tap + to log it. A scanned food is remembered, so scanning it again finds it.",
      },
      {
        icon: "list",
        title: "Simpler Navigation Settings",
        body: "Every page is now listed once. Tap a star to make it a favorite, and use the arrows to move it.",
      },
      {
        icon: "calculator",
        title: "Calculator Amount Is Back",
        body: "The bottom of the Calculator again shows how much you have left to allocate.",
      },
    ],
  },
  {
    version: "11.4.2",
    date: "January 2027",
    lead: "Logging a meal is clearer, from finding a food to setting its servings.",
    highlights: [
      {
        icon: "meals",
        title: "Easier Meal Logging",
        body: "One search box finds your foods and stays open while you add several. Foods in the meal show their servings with − and +, and the calories follow.",
      },
      {
        icon: "list",
        title: "New Food on Its Own Page",
        body: "Adding a new food opens its own form with a single Save button. Say what one serving is, then its calories and nutrients.",
      },
    ],
  },
  {
    version: "11.4.1",
    date: "January 2027",
    lead: "Tabs are simpler and lighter on every page.",
    highlights: [
      {
        icon: "sparkle",
        title: "Cleaner Tabs",
        body: "Tabs and small choices are now plain words with a line under the one you picked. In Meals, the tabs come first and the date sits below them on a phone.",
      },
    ],
  },
  {
    version: "11.4.0",
    date: "January 2027",
    lead: "Exports and restores keep more of your data, and your health history is easier to browse.",
    highlights: [
      {
        icon: "download",
        title: "Safer Exports and Imports",
        body: "CSV files now keep links between transactions and events, skipped dates, repeat end dates, reserved funds and empty to-do lists. Importing the same file twice adds nothing. Restoring a backup merges your categories and wallets. Download a fresh backup to get the most from this.",
      },
      {
        icon: "list",
        title: "History, 7 Days at a Time",
        body: "Workouts and the new History tab in Meals show one week per page, with each day folded.",
      },
      {
        icon: "exercise",
        title: "Ask Before Logging",
        body: "Logging a workout template now asks first, and tells you if you already logged it today. The Health CSV has moved to Account → Exports & Imports.",
      },
    ],
  },
  {
    version: "11.3.1",
    date: "January 2027",
    lead: "Familiar buttons are now icons, so dialogs take less room on a phone.",
    highlights: [
      {
        icon: "sparkle",
        title: "Fewer Words on Buttons",
        body: "Edit, delete, cancel, restore and other familiar actions are now icons. On a computer, rest the pointer on one to see its name.",
      },
    ],
  },
  {
    version: "11.3.0",
    date: "January 2027",
    lead: "See how your meals and exercise change, and log pace and incline. The health data notice has changed, so Hushkeibo asks you to agree again if you use Health.",
    highlights: [
      {
        icon: "progress",
        title: "Progress",
        body: "A new Health page. Compare 4 weeks, 12 weeks or 12 months of workouts, distance, calories, water and weight with the time before, and see how each exercise moved. Export it as CSV.",
      },
      {
        icon: "exercise",
        title: "Pace, Incline and Distance",
        body: "Add a speed in km/h or min/km to walking, running and cycling, and an incline to walking and running. Rowing takes a pace per 500 m and swimming per 100 m. You get a closer calorie estimate and your distance. Past workouts keep their figures.",
      },
      {
        icon: "list",
        title: "Tidier Workouts",
        body: "Exercises fold to one line and open one at a time. Templates show each name on the left and its figures on the right.",
      },
      {
        icon: "calculator",
        title: "How Figures Are Worked Out",
        body: "Transparency now lists every calculation in the app, one short line each.",
      },
    ],
  },
  {
    version: "11.2.0",
    date: "December 2026",
    lead: "Saving money now raises your level.",
    highlights: [
      {
        icon: "piggy",
        title: "Savings Earn Points",
        body: "Every 100 you save is 1 point toward your level on Home, in your wallet's own currency. Past savings and Big Expenses deposits count too, so your level may jump. Taking money out takes its points back.",
      },
    ],
  },
  {
    version: "11.1.0",
    date: "December 2026",
    lead: "Water in Meals, updated health targets, new colors, clearer Terms and a Privacy Policy. The Terms and the health data notice have changed, so Hushkeibo asks you to accept them again.",
    highlights: [
      {
        icon: "meals",
        title: "Water",
        body: "Meals now shows a daily water goal from your body profile. Tap to log what you drink, or type the exact amount. To get reminders, link it to Nudge, then change its goal, times and amount per tap as you like. Both pages stay in step.",
      },
      {
        icon: "calculator",
        title: "Health Figures Checked",
        body: "Every health figure was checked against its official source. Calorie targets now use the 2023 equations from the US National Academies, so yours may be higher than before, along with protein, carbs, fat, fibre, sugar and saturated fat. Targets you typed stay. Vitamin A from food such as carrots no longer reads High.",
      },
      {
        icon: "sparkle",
        title: "More Colors",
        body: "Four new accent colors (Sakura, Wisteria, Matcha and Lagoon) and four new base colors (Sand, Blush, Mist and Snow). Snow is pure white, or true black in dark mode. Choose them under Account → Preferences.",
      },
      {
        icon: "shield",
        title: "A Privacy Policy",
        body: "One page says what is encrypted, what the server can read, who handles your data and how to delete it. Find it under Account → Privacy policy, or on the website.",
      },
      {
        icon: "info",
        title: "Clearer Terms",
        body: "The Terms now cover who can use Hushkeibo, your recovery phrase, financial and crypto disclaimers, closing an account, and Malaysian law. How your data is handled has not changed.",
      },
    ],
  },
  {
    version: "11.0.0",
    date: "December 2026",
    lead: "Custos is now Hushkeibo. Your account, ledger and backups stay the same, and the app has a new web address. The Terms have changed, so Hushkeibo asks you to accept them again.",
    highlights: [
      {
        icon: "sparkle",
        title: "A New Name and Logo",
        body: "Hushkeibo joins “hush” and “kakeibo”, the Japanese household ledger. The new logo is an “h” sheltering one seed. If you sign in with a Web3 wallet, the request that makes your encryption key still shows the old name, because the key depends on that exact text.",
      },
      {
        icon: "info",
        title: "A New Web Address",
        body: "The app is now at hushkeiboapp.nightfuryequinn.app and the website at hushkeibo.nightfuryequinn.app. On the new address, sign in with your recovery phrase or Web3 wallet, then set up Face ID and push notifications again. The old app address has since been retired.",
      },
      {
        icon: "bell",
        title: "Confirm Your Email",
        body: "Email reminders and budget alerts now go only to an address you have confirmed with a 6-digit code. If you already use email, confirm it once under Account → Data & privacy. Push notifications are not affected.",
      },
      {
        icon: "shield",
        title: "Statistics Are Off Until You Say Yes",
        body: "Visit and speed statistics from Vercel load only after you allow them, and stop as soon as you turn them off. Earlier answers to the old data-sharing question were not carried over.",
      },
      {
        icon: "list",
        title: "Easier on Small Screens",
        body: "Phones held sideways show more of the page, buttons are easier to tap, and typing no longer zooms the page on iPhone. Each calendar day can be opened from the keyboard and shows how many more events it has.",
      },
      {
        icon: "info",
        title: "Clearer Messages",
        body: "Connection problems are explained in plain words in both languages, and the Chinese interface uses one term for each idea.",
      },
      {
        icon: "wallet",
        title: "Recurring Transactions Fixed",
        body: "Accounts with many recurring transactions are now processed in full, and a series on the 31st keeps its day after shorter months.",
      },
    ],
  },
  {
    version: "10.2.0",
    date: "December 2026",
    lead: "Meet Reflections: your own life quests, brought back to you morning and night, with a level that grows as you live them. The Terms and the health data notice have changed, so Hushkeibo asks you to accept them again.",
    highlights: [
      {
        icon: "quest",
        title: "Reflections",
        body: "Write down what you want to live by or reach one day. Tick a quest on the days you reflect on it, and mark it achieved when you get there. Changed your mind? Bring it back.",
      },
      {
        icon: "bell",
        title: "Morning and Night",
        body: "One quest arrives as a notification in the morning and one at night, at the times you set. Several quests take turns. While a quest’s notification is on, the server keeps a readable copy of its words; turn it off to remove the copy.",
      },
      {
        icon: "sparkle",
        title: "Your Level on Home",
        body: "Reflections, Daily, Nudge, Exercise and Meals now add up to one level, with a streak for every day you do any of them. Your past records count too. Everything is worked out on your device.",
      },
      {
        icon: "exercise",
        title: "Weight History",
        body: "Open Weight History under Body to change, move or delete any past weight. Past workouts keep the weight they were logged with.",
      },
    ],
  },
  {
    version: "10.1.0",
    date: "December 2026",
    lead: "Look up foods, link workouts to Daily, and see fairer Health figures. The health data notice has changed, so Hushkeibo asks you to agree again.",
    highlights: [
      {
        icon: "meals",
        title: "Look Up Foods",
        body: "Search Open Food Facts by name, type a barcode or scan it with your camera. The numbers fill the form for you to check before saving. Your browser asks Open Food Facts directly, and only when you press the button or scan.",
      },
      {
        icon: "daily",
        title: "Workouts in Daily",
        body: "Link a routine to a workout template when you edit it. Logging the workout ticks the routine, and ticking the routine logs the workout. Untick it and both are undone. A switch turns the second part off.",
      },
      {
        icon: "exercise",
        title: "Fairer Figures",
        body: "Calories burned now count only the extra energy above resting, so past workouts show lower numbers. Protein, carbs and fat are marked High or Low by the published healthy ranges instead of 10% over a target.",
      },
      {
        icon: "insights",
        title: "Seven Days at a Glance",
        body: "Meals and Exercise show the last 7 days as a chart, and Body shows your weight over time.",
      },
      {
        icon: "calculator",
        title: "Two Decimals Everywhere",
        body: "Amounts, weights, distances and percentages always show two decimals. Wallet income, starting balances and event holds also keep their cents now.",
      },
      {
        icon: "sparkle",
        title: "Smoother Movement",
        body: "Dialogs, menus, messages and rows leave as gently as they arrive, and pages scroll smoothly with a mouse wheel. Nothing moves if your device asks for reduced motion.",
      },
    ],
  },
  {
    version: "10.0.0",
    date: "December 2026",
    lead: "Two new pages, Meals and Exercise, under Health in the Menu. They stay off until you turn them on.",
    highlights: [
      {
        icon: "meals",
        title: "Meals",
        body: "Type a food once and use it again. See the calories you have left today, protein, carbs and fat, and 14 more nutrients when you want them.",
      },
      {
        icon: "list",
        title: "Templates That Fit You",
        body: "Mark what your body already has too little or too much of. Each day of meals you save as a template shows what is high, what is low and whether it fits.",
      },
      {
        icon: "exercise",
        title: "Exercise",
        body: "Log strength, dynamic and aerobic sessions with an estimate of the calories burned. It is shown beside your food target and never changes it.",
      },
      {
        icon: "info",
        title: "BMI and Daily Targets",
        body: "Add your height and weight and Hushkeibo works them out, using the BMI ranges for Asian adults. These are estimates, not medical advice.",
      },
      {
        icon: "bell",
        title: "Meal and Workout Reminders",
        body: "Set a time for each meal or workout. Hushkeibo stays quiet once you have logged it, and the notification never names your food or workout.",
      },
      {
        icon: "shield",
        title: "Your Health Data, Your Choice",
        body: "Entries are encrypted on your device. You agree first, and can withdraw and delete them under Account → Data & privacy. The Terms have been updated, so Hushkeibo asks you to accept them again.",
      },
      {
        icon: "info",
        title: "Delete Your Account",
        body: "Under Account → Data & privacy, delete your account and everything in it. Hushkeibo asks for your passphrase and recovery phrase, then asks once more.",
      },
    ],
  },
  {
    version: "9.2.1",
    date: "December 2026",
    lead: "Insights now follows Kakeibo, the Japanese household ledger, and the small controls around it are calmer.",
    highlights: [
      {
        icon: "insights",
        title: "Insights in Four Questions",
        body: "What came in, what did you keep, where did it go, and what could change? Each question opens with one figure, and the charts and trends you had before sit under it.",
      },
      {
        icon: "daily",
        title: "The Same Time Picker for Routines",
        body: "Choose a routine's reminder time with the picker you already use for events.",
      },
      {
        icon: "sparkle",
        title: "Softer Keyboard Focus",
        body: "The control you reach with Tab now has a soft fill instead of a border, with space around it.",
      },
      {
        icon: "tags",
        title: "Tidier Categories on Phones",
        body: "The type and Built-in labels now sit together under each category name.",
      },
      {
        icon: "info",
        title: "The Logo Opens Our Website on Phones",
        body: "Tap the Hushkeibo logo to open the website in a new tab, as on desktop. Use the bottom bar or Menu to go to Home.",
      },
    ],
  },
  {
    version: "9.1.1",
    date: "December 2026",
    lead: "Choose where reminders reach you, reset a forgotten passphrase, and work out amounts where you type them.",
    highlights: [
      {
        icon: "bell",
        title: "Email, Device or Both",
        body: "Choose how event reminders and budget alerts reach you. Hushkeibo asks once if you have not chosen, and you can change it under Account → Preferences. Nudge and Daily reminders always use device notifications.",
      },
      {
        icon: "shield",
        title: "Forgot Your Passphrase?",
        body: "Reset it from the unlock screen with your recovery phrase. Your ledger is not changed. Face ID is turned off, so turn it on again under Preferences. Passphrase fields also have an eye button that shows what you typed.",
      },
      {
        icon: "calculator",
        title: "A Calculator in Every Money Field",
        body: "Tap the calculator icon beside an amount, work out the total, then use it. It is there for transactions, budgets, wallets, savings targets, plans, fuel and event holds.",
      },
      {
        icon: "info",
        title: "Clearer Terms Message",
        body: "Accepting the Terms on an outdated copy of Hushkeibo showed “[object Object]”. It now explains the problem and offers an update.",
      },
      {
        icon: "piggy",
        title: "Easier to Read and Tap",
        body: "Savings subcategories and nudges have more space between them, and the Nudge decrease and increase buttons are the same width.",
      },
      {
        icon: "car",
        title: "Maintenance Log for Vehicles",
        body: "Record each service with its name, date, service mileage, odometer and fee. Add it to your calendar as an appointment that keeps the same name and date as the service, log the payment as a transaction, and find any service in search.",
      },
      {
        icon: "daily",
        title: "Correct a Past Nudge Count",
        body: "Open a nudge's History, choose a day and edit its count. Today's count does not change.",
      },
      {
        icon: "list",
        title: "Your Tasks on Home",
        body: "Home now lists every unfinished task with its list's icon, so you no longer open To-Do to see what is left.",
      },
      {
        icon: "download",
        title: "Sharper Home Screen Icon",
        body: "Hushkeibo now includes icons sized for iPhone and Android home screens. If you already added it, remove it and add it again to see the new icon.",
      },
    ],
  },
  {
    version: "9.1.0",
    date: "December 2026",
    lead: "Set your own Nudge reminder times, export your full history, and read Calculator at a glance.",
    highlights: [
      {
        icon: "download",
        title: "Complete Exports and Backups",
        body: "Transaction CSVs and encrypted backups now include every record, not only the last 36 months, and schedule CSVs include every month. Backups also keep your base color. If you rely on an older file, download a new one from Account → Exports & imports.",
      },
      {
        icon: "calculator",
        title: "Calculator as One Worksheet",
        body: "Read down from gross amount to deductions, net and category budgets, with every amount in one column. The amount left to allocate stays in view.",
      },
      {
        icon: "bell",
        title: "Nudge at Times You Choose",
        body: "Give a nudge up to 12 set times a day, such as 8:00 AM, 1:00 PM and 6:00 PM, or keep the repeating interval. Reminders usually arrive within 15 minutes of the time and stop once you reach the day's goal. Changing your timezone now moves nudges to the new time.",
      },
      {
        icon: "bell",
        title: "A Simpler Nudge Page",
        body: "Each nudge is now a compact row with its count, check-in buttons and reminder switch. The form groups the habit, daily goal and reminders.",
      },
      {
        icon: "piggy",
        title: "Savings by Subcategory",
        body: "Open the subcategory list on a savings card to see the amount saved, goal and progress for each one.",
      },
      {
        icon: "tags",
        title: "Built-in Labels and Open Activity",
        body: "Categories and subcategories that came with Hushkeibo now carry a Built-in label. Only these names are translated. Daily always shows your Activity.",
      },
    ],
  },
  {
    version: "9.0.0",
    date: "December 2026",
    lead: "Hushkeibo has a calmer look, and you can now use it in Simplified Chinese.",
    highlights: [
      {
        icon: "sparkle",
        title: "A Calmer Design",
        body: "Every page has more space, larger text and fewer boxes, in light and dark. New profiles start with a warm red. If you chose an accent or surface color, it stays.",
      },
      {
        icon: "info",
        title: "简体中文",
        body: "Switch between English and Simplified Chinese under Account → Preferences. The choice applies to this device and works offline. Your own names and notes are never translated. Reminder emails and server notifications stay in English.",
      },
      {
        icon: "list",
        title: "Clearer Page Names",
        body: "Piggies is now Savings, and Capitals is now Big expenses. Your records, exports and backups are unchanged.",
      },
    ],
  },
  {
    version: "8.2.0",
    date: "December 2026",
    lead: "Choose when each Daily routine reminds you and review your activity a week at a time.",
    highlights: [
      {
        icon: "bell",
        title: "Daily Routine Reminders",
        body: "Each unfinished routine can remind you on subscribed devices. Set a time in the routine editor or use 7 PM in your account timezone. Weekly reminders run on Monday.",
      },
      {
        icon: "daily",
        title: "Shorter Activity Views",
        body: "Switch between 7, 14 and 28 days. Browse earlier weeks and select a scheduled occurrence to update your check-in.",
      },
    ],
  },
  {
    version: "8.1.0",
    date: "November 2026",
    lead: "Find your favorite pages from Menu and see what Hushkeibo can read in Transparency.",
    highlights: [
      {
        icon: "list",
        title: "Favorites First In Menu",
        body: "Open Menu beside Search to find your four favorites and the rest of your pages in groups. Choose your favorites and start page under Account → Navigation.",
      },
      {
        icon: "sparkle",
        title: "Motion That Respects Your Settings",
        body: "Page transitions and section reveals use shared motion across the app and website. Both follow your device’s reduced-motion setting.",
      },
      {
        icon: "shield",
        title: "Clearer Privacy Details",
        body: "Transparency explains what stays encrypted, what Hushkeibo can see, and what enabling reminders shares. Open the technical diagrams for more detail.",
      },
      {
        icon: "info",
        title: "Open The Website Menu When You Want It",
        body: "Click, tap, or use Enter or Space on Menu on the public homepage, Offers, and Services.",
      },
    ],
  },
  {
    version: "8.0.1",
    date: "November 2026",
    lead: "Category and subcategory budgets can be edited from Budgets and from Calculator.",
    highlights: [
      {
        icon: "budget",
        title: "Subcategory Amounts In Budgets",
        body: "Tap a subcategory on its category card to set or clear that amount. The category budget stays the ceiling.",
      },
      {
        icon: "calculator",
        title: "Category Budgets In Calculator",
        body: "Set a category amount above its subcategory breakdown. A blank category field still uses the subcategory total.",
      },
    ],
  },
  {
    version: "8.0.0",
    date: "November 2026",
    lead: "Hushkeibo has a new typeface and more room around the things you do each day.",
    highlights: [
      {
        icon: "wallet",
        title: "A Quieter Ledger",
        body: "Zen Kaku Gothic Antique and wider spacing between sections help balances, entries, and actions stand apart.",
      },
      {
        icon: "sparkle",
        title: "Updated Theme Colors",
        body: "New profiles start with indigo on washi. Your saved accent and surface selections now use their redesigned colors.",
      },
    ],
  },
  {
    version: "7.0.6",
    date: "November 2026",
    lead: "Total Budget matches the amounts you apply from Calculator.",
    highlights: [
      {
        icon: "calculator",
        title: "Review The Total Before Applying",
        body: "Calculator shows the new Total Budget and marks each saved budget that a blank or zero allocation will clear.",
      },
      {
        icon: "budget",
        title: "Budget Totals Match The Category List",
        body: "Total Budget and Reserved count only the spending and savings categories shown in Budgets.",
      },
    ],
  },
  {
    version: "7.0.5",
    date: "November 2026",
    lead: "Reserved budget only counts holds that are still coming up.",
    highlights: [
      {
        icon: "budget",
        title: "Past Holds Release On Their Own",
        body: "A budget hold whose date has passed stops reserving money, even if no payment was logged.",
      },
      {
        icon: "calendar",
        title: "Log Payment Releases The Right Day",
        body: "Changing the payment date no longer leaves the scheduled occurrence's hold stuck in Reserved.",
      },
      {
        icon: "tags",
        title: "No Hidden Holds",
        body: "Holds on archived or deleted categories no longer count toward Reserved or shrink Available.",
      },
    ],
  },
  {
    version: "7.0.4",
    date: "November 2026",
    lead: "New events save again.",
    highlights: [
      {
        icon: "calendar",
        title: "New Events Save",
        body: "Creating an event no longer fails with an invalid id. The calendar mints a real id before it syncs.",
      },
    ],
  },
  {
    version: "7.0.3",
    date: "November 2026",
    lead: "Face ID and fingerprint stay set up, and signing in stays put.",
    highlights: [
      {
        icon: "shield",
        title: "Face ID Stays Set Up",
        body: "Setting up Face ID or fingerprint saves on the first prompt. If it doesn't work, you can try again instead of being asked to skip it.",
      },
      {
        icon: "info",
        title: "Sign-In Stays Put",
        body: "Renewing a session no longer replaces the login cookie, so coming back later still finds you signed in.",
      },
    ],
  },
  {
    version: "7.0.2",
    date: "November 2026",
    lead: "Encrypted backups keep your links, recurring posts and reminder emails are more reliable, and Transparency diagrams stay current.",
    highlights: [
      {
        icon: "download",
        title: "Backups Keep The Same Records",
        body: "Restoring an encrypted backup reuses the original ids, so linked events, expenses and fill-ups stay connected instead of duplicating. The pack also includes the full schedule, not just the month you were viewing.",
      },
      {
        icon: "calendar",
        title: "Recurring Posts Finish Their Round",
        body: "A slow cron run no longer skips later series after it hits the time budget, and overlapping inserts of the same occurrence are ignored.",
      },
      {
        icon: "bell",
        title: "Reminder Emails Respect The Cap",
        body: "Scheduled reminder emails now share the same per-account hourly limit as confirmations and budget alerts. Push still goes out.",
      },
      {
        icon: "shield",
        title: "Safer Defaults",
        body: "Setting a default wallet, editing a fill-up's vehicle, and the first save of categories no longer race or touch someone else's row.",
      },
    ],
  },
  {
    version: "7.0.1",
    date: "November 2026",
    lead: "Suggestions is retired, and syncing, reminders and sign-out are sturdier.",
    highlights: [
      {
        icon: "shield",
        title: "Suggestions Retired",
        body: "Suggestions has been removed. Its recommendation history is erased from this device and the server. The data-sharing preference is back under Data & privacy.",
      },
      {
        icon: "wifi-on",
        title: "Offline Edits Stay In Order",
        body: "An edit made while its record is still waiting to sync now waits for it, and a new edit to a failed change retries automatically.",
      },
      {
        icon: "bell",
        title: "One Reminder, Once",
        body: "Overlapping reminder runs no longer send the same email or push twice, and reminder emails are rate-limited per account.",
      },
      {
        icon: "info",
        title: "Easier To Use",
        body: "Switches and buttons are announced properly by screen readers, fields no longer zoom the page on iPhone, and the app loads faster.",
      },
    ],
  },
  {
    version: "6.6.2",
    date: "October 2026",
    lead: "Clearer routines, a calmer habit garden, and more consistent controls.",
    highlights: [
      {
        icon: "daily",
        title: "Daily, Simplified",
        body: "Add routines from one place beside the page title. New routines follow Today or This week. Open Activity for past check-ins, or Archived to restore a routine.",
      },
      {
        icon: "bell",
        title: "A Calmer Habit Garden",
        body: "Blooms and daily counts take the lead. Open History to browse monthly totals. The Reminders switch controls notifications; you can keep logging with reminders off.",
      },
      {
        icon: "list",
        title: "History Opens Where You Need It",
        body: "Search results expand the matching Daily activity or Nudge calendar and take you to the selected date. Errors appear beside the action that needs attention.",
      },
      {
        icon: "info",
        title: "Steadier Controls And Dialogs",
        body: "Consistent keyboard focus, action hints that stay within the screen, and clearer selection states. Dialogs return focus to the right control, including after discarding edits. Daily and Nudge editors fill the screen on phones.",
      },
    ],
  },
  {
    version: "6.6.1",
    date: "October 2026",
    lead: "Search everything, catch up on Daily, grow your habit garden, and give every subcategory a budget.",
    highlights: [
      {
        icon: "list",
        title: "Search All Of Hushkeibo",
        body: "Find records across wallets and dates, plus pages and settings. Open a match directly. Search stays on your device; offline results cover downloaded records.",
      },
      {
        icon: "wifi-on",
        title: "Sync Recovers On Its Own",
        body: "After a dropped connection or a timeout, Hushkeibo keeps checking and sends your queued changes as soon as it can reach the server again.",
      },
      {
        icon: "sparkle",
        title: "A Quieter Interface",
        body: "Clearer labels, shorter help text and consistent dialog controls, with the same editorial style. The website now covers Daily, Nudges and search too.",
      },
      {
        icon: "daily",
        title: "Your Routine History",
        body: "Higher-contrast twelve-week activity heatmaps follow Today or This week. Browse earlier weeks and tick missed occurrences; your points and streaks update with them.",
      },
      {
        icon: "bell",
        title: "Your Habit Garden At a Glance",
        body: "Nudge blooms as you reach your goal. Its calendar shows daily totals without a detailed log. Notify me stays visible above the buttons when adding or editing a nudge.",
      },
      {
        icon: "calculator",
        title: "Allocate To Subcategories",
        body: "Enter a budget for each subcategory. Parent totals roll up automatically, and the confirmation shows the breakdown before you save.",
      },
      {
        icon: "shield",
        title: "Stay Unlocked, If You Choose",
        body: "Turn on Preferences → Stay unlocked on this device to skip the passphrase on reloads for twelve hours. It is off by default because it keeps your unlock keys in this browser's storage; signing out or clearing local data removes them.",
      },
      {
        icon: "shield",
        title: "More Private Nudges",
        body: "Check-in times are now encrypted, Nudge data is padded so its size reveals less, and a Nudge you edit offline no longer keeps its notification text on this device while it waits to sync.",
      },
      {
        icon: "tags",
        title: "Category Hints Stay Visible",
        body: "Action hints now sit outside clipped category cards and stay within the screen.",
      },
      {
        icon: "download",
        title: "Nudge History In Backups",
        body: "Encrypted backups now include Nudges and their complete check-in history. Older backups remain supported.",
      },
    ],
  },
  {
    version: "6.6.0",
    date: "October 2026",
    lead: "Nudge keeps your small habits on schedule, and archived Daily routines can come back.",
    highlights: [
      {
        icon: "bell",
        title: "Nudge",
        body: "Add a repeating reminder such as drinking water: a title, a daily goal with your own unit, and how often, from every 30 minutes to every 12 hours. Count each one with +1, and it stays quiet once the day's goal is met.",
      },
      {
        icon: "bell",
        title: "Push Only, Inside Your Hours",
        body: "Nudges arrive as notifications on the devices where you turned them on, only between the hours you pick, and never by email. While a nudge is on, its title, goal and description are readable on the server so the notification can show them; Transparency lists exactly what.",
      },
      {
        icon: "daily",
        title: "Restore Archived Routines",
        body: "An archived Daily routine now has a Restore button. It comes back with its points and its streak, and the days it was archived don't count as misses.",
      },
    ],
  },
  {
    version: "6.5.1",
    date: "October 2026",
    lead: "Steadier controls, a search that scrolls, and more control over your Daily routines.",
    highlights: [
      {
        icon: "info",
        title: "Hints Below The Button",
        body: "Button hints now always appear underneath, including the ones in the top bar, and more icon buttons have them.",
      },
      {
        icon: "list",
        title: "Search That Scrolls",
        body: "Search pages now scrolls when there are more results than fit, while the search box stays in place.",
      },
      {
        icon: "calendar",
        title: "Add Event On The Day You Picked",
        body: "Open a day in Schedule, tap Add event, and it starts on that day instead of today.",
      },
      {
        icon: "daily",
        title: "Daily Notes And Clean-Up",
        body: "A routine's note now shows under its title. Repeats reads Everyday, Specific or Once a Week, and archived routines can be deleted along with their points.",
      },
      {
        icon: "capital",
        title: "Big Expenses",
        body: "The page name is now capitalised, and the wallet and month switchers line up with the page action button.",
      },
    ],
  },
  {
    version: "6.5.0",
    date: "October 2026",
    lead: "Every page is one tap away, Home is calmer, and Daily keeps your routines, points and streaks.",
    highlights: [
      {
        icon: "list",
        title: "Pages Always In View",
        body: "A sidebar on larger screens and a bottom bar on phones and tablets put every page one tap away. Favorites come first; the rest sit under More. Ctrl or Command + K searches pages.",
      },
      {
        icon: "daily",
        title: "Daily",
        body: "Add routines that repeat every day, on chosen weekdays, or once a week. Each completed one earns 10 points, and every routine keeps its own streak.",
      },
      {
        icon: "sparkle",
        title: "Choose Where Hushkeibo Opens",
        body: "Pick a start page in Account > Navigation. It applies on every screen, and a link you open still goes where it points.",
      },
      {
        icon: "insights",
        title: "A Calmer Home",
        body: "Home shows this month at a glance, Daily progress, today's schedule, to-dos and your latest transactions. The category donut and spending trend now live in Insights.",
      },
      {
        icon: "capital",
        title: "Plainer Names",
        body: "Overview is now Home, Piggies is Savings, and Capitals is Big expenses. Each page puts its main action, like Add transaction or Add event, beside its title.",
      },
    ],
  },
  {
    version: "6.4.2",
    date: "October 2026",
    lead: "Dialogs stay usable with the keyboard up, the app no longer reloads on its own, and reminder emails get a cleaner look.",
    highlights: [
      {
        icon: "info",
        title: "Room To Type",
        body: "Dialogs now fit above the on-screen keyboard and scroll inside themselves, while the page behind stays still.",
      },
      {
        icon: "wifi-on",
        title: "No Surprise Reloads",
        body: "Update ready only reloads once the new version has actually taken over, and Your changes now closes when you tap outside it.",
      },
      {
        icon: "bell",
        title: "Fresh Reminder Emails",
        body: "Reminder and confirmation emails use a new design, with holds and comments in their own cards.",
      },
      {
        icon: "shield",
        title: "Unlock In Style",
        body: "The unlock screen title now uses the same serif as the rest of sign-in.",
      },
    ],
  },
  {
    version: "6.4.1",
    date: "October 2026",
    lead: "The Add button reaches everything you can create, quick to-dos land where you want them, and dialogs stay put on phones.",
    highlights: [
      {
        icon: "sparkle",
        title: "Add Anything From Anywhere",
        body: "The Add button now creates lists, plans, categories, and fill-ups as well as transactions, events, and to-dos, from any view.",
      },
      {
        icon: "list",
        title: "Pick The List",
        body: "A quick to-do goes to the list you choose instead of always the first one.",
      },
      {
        icon: "info",
        title: "Steadier Dialogs",
        body: "The page behind a dialog no longer scrolls, the keyboard no longer pushes dialogs off screen, Open Hushkeibo no longer opens the keyboard on phones, and stray focus rings are gone from amount fields and budgets.",
      },
    ],
  },
  {
    version: "6.4.0",
    date: "October 2026",
    lead: "Deleting takes two steps, saving tells you what happened, and every screen lines up on the same edges.",
    highlights: [
      {
        icon: "shield",
        title: "Deletes Ask Twice",
        body: "Every delete now needs a second tap to confirm. Wallets, vehicles with records, plans with items, lists with tasks, and clearing this device also ask you to type the name first.",
      },
      {
        icon: "info",
        title: "Clearer Saving",
        body: "A short notice confirms each save and delete, and a failed save now says why. Escape closes and Enter saves in every dialog, and closing one with unsaved edits asks before discarding them.",
      },
      {
        icon: "sparkle",
        title: "Even Spacing Everywhere",
        body: "Rows, cards, and dialogs share one edge on phone, tablet, laptop, and desktop. Hover highlights no longer press against the text.",
      },
    ],
  },
  {
    version: "6.3.0",
    date: "October 2026",
    lead: "A little room for life: your money, time, and intentions come together in a living journal.",
    highlights: [
      {
        icon: "sparkle",
        title: "Your Everyday Journal",
        body: "Recent activity, today's schedule, upcoming plans, and monthly perspective share a quiet, responsive workspace.",
      },
      {
        icon: "list",
        title: "Open Hushkeibo",
        body: "Find every view in a searchable index with your existing favorites. Add expenses, events, or tasks from anywhere. Use Ctrl or Command + K.",
      },
      {
        icon: "wifi-on",
        title: "Ready Offline",
        body: "Daily edits save on your device, including when React Query detects you're offline. All view assets download for offline access; inspect pending changes and reload safely when an update is ready.",
      },
    ],
  },
  {
    version: "6.2.2",
    date: "September 2026",
    lead: "Capitals get a clearer card and a steadier monthly figure, and Calculator taxes can be a flat amount.",
    highlights: [
      {
        icon: "capital",
        title: "Capitals, Redesigned",
        body: "Each plan now reads Total, Saved, Paid, and Unspent at a glance, with a progress bar and a Save/mo and Remaining panel underneath. It fits phone screens too.",
      },
      {
        icon: "capital",
        title: "Save/Mo Holds Steady",
        body: "Save/mo used to shrink the moment you deposited mid-month. It now stays put all month and shows how much of this month's share is still left to deposit. Insights' Needed figure now uses the same number.",
      },
      {
        icon: "piggy",
        title: "Balances Update Straight Away",
        body: "A savings deposit added to a piggy or a Capitals plan now shows up right after it syncs, instead of sometimes disappearing until you refreshed. Piggies without a goal no longer show an empty ring.",
      },
      {
        icon: "calculator",
        title: "Flat-Amount Tax Lines",
        body: "Each Calculator tax line can be a percentage of gross or a fixed amount, and the total shows both.",
      },
      {
        icon: "tags",
        title: "Categories Filter, Tidied",
        body: "Filtering Categories by type now always starts from the left column instead of leaving a gap.",
      },
      {
        icon: "sparkle",
        title: "Supporter Chip, And a Leaner Profile",
        body: "Supporters get a gradient chip with their start month beside their name. The Expense and Income profiles drop the Data Pattern and Behavior text so the result reads faster.",
      },
    ],
  },
  {
    version: "6.1.2",
    date: "September 2026",
    lead: "A calmer, cleaner look across the app.",
    highlights: [
      {
        icon: "sparkle",
        title: "A Cleaner Look",
        body: "Headings now use Schibsted Grotesk instead of a display serif, cards sit flatter with tighter corners, and every page title carries its view's icon.",
      },
      {
        icon: "info",
        title: "Labels On Hover",
        body: "Icon-only buttons show their name on hover or keyboard focus. Buttons, inputs, and menu rows are now at least 40px tall (44px on phones).",
      },
      {
        icon: "list",
        title: "Roomier Settings",
        body: "Data & Privacy, Import & Export, Terms, and Navigation open wider; Preferences and Support Hushkeibo are shorter. The quick-add button and sign-in buttons now follow your accent color.",
      },
    ],
  },
  {
    version: "6.1.1",
    date: "September 2026",
    lead: "Arithmetic amounts round cleanly, and Overview's By Category now covers Income too.",
    highlights: [
      {
        icon: "calculator",
        title: "Arithmetic Rounds To Cents",
        body: "Typing an expression like 10/3 into an amount field used to fill in every decimal place. It now rounds to 2 decimal places, same as any other money value.",
      },
      {
        icon: "insights",
        title: "By Category, Now With Income",
        body: "Overview's By Category donut has an Expense / Income toggle, so you can see your income broken down by category right from the home screen.",
      },
    ],
  },
  {
    version: "6.1.0",
    date: "September 2026",
    lead: "A smoother sign-in, more colors, and a tidier Overview and Insights.",
    highlights: [
      {
        icon: "sparkle",
        title: "One Loading Screen, Not Two",
        body: "Signing in no longer flashes through two separate loading screens with different messages — just one, straight through to your ledger.",
      },
      {
        icon: "list",
        title: "Mobile Opens On Your First Tab",
        body: "On phones, Hushkeibo now lands on whichever view you put first under Account → Navigation, instead of always Overview. Desktop still opens on Overview. Also dropped the glow behind the sidebar logo in dark mode.",
      },
      {
        icon: "sparkle",
        title: "More Colors, And They Stick",
        body: "Picking an accent color could occasionally snap back to the old one — fixed. Four new accents (Plum, Teal, Amber, Steel) plus a new Base Color picker for the app's background, both under Account → Support Hushkeibo.",
      },
      {
        icon: "insights",
        title: "By Category Leads Overview; Piggy Insights",
        body: "By Category now opens the Overview page. Insights adds an Expense Profile header and a divider before Spending Habit, Income, and Savings — and Saving Insights is renamed Piggy Insights.",
      },
    ],
  },
  {
    version: "6.0.0",
    date: "September 2026",
    lead: "A decluttering pass across Insights and Transparency, encrypted backups that now cover your account settings too, a simpler Support Hushkeibo (accent colors are free for everyone now), and a quicker way to log a fill-up.",
    highlights: [
      {
        icon: "insights",
        title: "Insights, Decluttered",
        body: "Category trends and top subcategories now lead the page, Spending Habit reads as its own section, and a pile of redundant subtitles and metric tiles across Spending, Income, and Savings are gone. Income trends and top sources now lead the Income section too.",
      },
      {
        icon: "shield",
        title: "Transparency, Rewritten",
        body: "Shorter, corrected, and less repetitive — the same collection detail and diagrams, without three near-empty panels and a paragraph that said the same thing twice.",
      },
      {
        icon: "download",
        title: "Backups Now Cover Your Settings",
        body: "Encrypted backup and restore now include your account and profile preferences — notify email, timezone, accent, and nav layout — not just ledger data.",
      },
      {
        icon: "sparkle",
        title: "Support, Simplified",
        body: "Removed the paid Supporter tier and its payment link. Accent colors are free for everyone now; tipping via Ko-fi or GitHub Sponsors stays.",
      },
      {
        icon: "car",
        title: "One Tap To Log a Fill-Up",
        body: "The Vehicles quick-add button now opens Add Fill Up directly. With more than one vehicle, pick which one first — with just one, it skips straight to the form.",
      },
    ],
  },
  {
    version: "5.1.1",
    date: "September 2026",
    lead: "Hushkeibo now opens and unlocks with no connection at all, showing your last-synced data — and most edits made while offline now save right away and quietly sync once you're back online. Plus a Spending & Earning fix: money moved into savings now counts toward what you've spent.",
    highlights: [
      {
        icon: "wifi-on",
        title: "Works With No Connection",
        body: "Opening Hushkeibo with no signal now takes you straight to unlock and your last-synced ledger, instead of dropping you back to sign-in. A small indicator up top shows when you're offline, and how many changes are waiting to sync.",
      },
      {
        icon: "download",
        title: "Offline Edits Sync Automatically",
        body: "Expenses, schedule events, to-do lists, Capitals plans, vehicles, fuel fills, budgets, and categories all save immediately with no connection — Hushkeibo queues each change and sends it the moment you're back online, with nothing to redo. A few things that need the server to decide the outcome — editing a repeating transaction, a scoped delete, changing wallets, or a category transfer — still need a connection, same as before.",
      },
      {
        icon: "insights",
        title: "Savings Now Count As Spending",
        body: "The Spending & Earning chart and its budget line were disagreeing whenever you moved money into savings — the budget line already counted it, the spend line didn't. Now they match: a savings deposit counts as spend, and a withdrawal is credited back.",
      },
    ],
  },
  {
    version: "5.0.1",
    date: "September 2026",
    lead: "A security and privacy hardening pass: sign-in is now double-checked against tampering, budget alert emails respect your notification settings before anything leaves your device, and recovery-phrase handling and local caches got a cleanup.",
    highlights: [
      {
        icon: "shield",
        title: "Sign-In Double-Checked",
        body: "Hushkeibo now verifies the exact shape of every sign-in request before your wallet signs it, closing a theoretical path a compromised server could have used toward your encryption key.",
      },
      {
        icon: "bell",
        title: "Budget Alerts Respect Your Settings",
        body: "Budget alert emails now only leave your device when alerts are turned on and a notify email is set. Previously that check only happened after the message had already reached the server.",
      },
      {
        icon: "info",
        title: "Recovery Phrase Handling, Tightened",
        body: "Viewing your recovery phrase, copying it, and importing one all got safer: the phrase no longer lingers in a shared cache after a one-time reveal, copies clear from your clipboard after 30 seconds, and your keyboard won't offer to autocomplete or spell-check the words.",
      },
      {
        icon: "sparkle",
        title: "Cleaner Local Caches",
        body: "The offline cache and service worker now clean up after themselves — old entries expire, deploys clear out stale cached files, and switching between multiple identities on one device no longer leaves orphaned data behind.",
      },
    ],
  },
  {
    version: "5.0.0",
    date: "September 2026",
    lead: "Face ID and Touch ID now prompt on their own when you open Hushkeibo, the old 'we may share your data' claim is retired for good, and optional tips or a monthly Supporter subscription are the only way this ever gets funded. (The subscription was retired in 6.0.0.)",
    highlights: [
      {
        icon: "shield",
        title: "Face ID Prompts Automatically",
        body: "The unlock screen asks for Face ID or Touch ID as soon as it opens instead of waiting for you to press a button. The Unlock with Face ID button is still there as a fallback, and your device passphrase always works.",
      },
      {
        icon: "sparkle",
        title: "Straight To Your Identity",
        body: "If this device already has Face ID set up for the identity you last used, Hushkeibo skips the welcome screen and opens that identity's unlock screen directly. Signing out on purpose clears this, so you land back on the welcome screen next time.",
      },
      {
        icon: "info",
        title: "The Old Sharing Claim Is Retired",
        body: "Hushkeibo never actually shared anything — the data-sharing switch under Data & privacy only ever recorded a preference. That claim is gone from the Terms; nothing is shared today, and nothing has ever been shared.",
      },
      {
        icon: "piggy",
        title: "Optional Ways To Support",
        body: "Account → Support Hushkeibo links to tips (Ko-fi, GitHub Sponsors) and a monthly Supporter subscription — a badge next to your name and a choice of accent colors. Free features never change either way. (The subscription was retired in 6.0.0; since 6.2.2 supporters are marked by hand with a chip beside their name.)",
      },
      {
        icon: "list",
        title: "No More Duplicate Active Sessions",
        body: "Signing back in from a browser that lost its session cookie used to add a new entry to Active Sessions every time. It now replaces that browser's prior entry instead of stacking a duplicate — a genuinely different device is still tracked separately.",
      },
    ],
  },
  {
    version: "4.5.5",
    date: "September 2026",
    lead: "Calculator allocation can use a currency amount per category instead of only percentages, with a Percent / Amount toggle that converts your draft.",
    highlights: [
      {
        icon: "calculator",
        title: "Allocate By Amount Or Percent",
        body: "Allocate by Category now has a Percent / Amount toggle. Type a currency amount per expense category until the total matches net after tax, or keep using percentages that total 100%. Switching modes converts the current draft when net is set.",
      },
      {
        icon: "budget",
        title: "Live Remaining In Currency",
        body: "Amount mode tracks leftover dollars on the same progress bar, so you can see how much is left or over before you apply to wallet budgets.",
      },
    ],
  },
  {
    version: "4.4.5",
    date: "September 2026",
    lead: "Wide desktop layouts get denser two-column reading for Budgets, Taxonomy, Transactions, and Upcoming; Calculator becomes a setup cockpit; Capital cards stay one column until 1280px; Transparency diagrams stack top-to-bottom; Insights and Fuel keep their editorial polish with a warmer light theme; dark mode contrast meets WCAG AA.",
    highlights: [
      {
        icon: "insights",
        title: "Insights And Fuel, Redesigned",
        body: "What Stands Out, Spending Habit, Income Profile, Saving Insights, and Fuel Insights use a responsive bento layout with clearer metric cards, pastel tone washes, and denser signal tiles on phone, tablet, and desktop.",
      },
      {
        icon: "budget",
        title: "Wide-Screen Budgets, Taxonomy, And Lists",
        body: "From 1280px up, Budget by Category, Your Taxonomy, the Transactions list, and Schedule Upcoming switch to two-column card grids so long rows stop stretching across the monitor.",
      },
      {
        icon: "calculator",
        title: "Calculator Cockpit",
        body: "Income and Tax Collection sit side-by-side on larger screens. Allocate by Category shows a live percentage progress bar and responsive allocation cards with Azeret Mono amounts.",
      },
      {
        icon: "capital",
        title: "Capital Cards Stay Readable",
        body: "Capitals and Vehicles keep a single-column card stack until 1280px, then open to two columns so stats and actions are not cramped on laptop widths.",
      },
      {
        icon: "shield",
        title: "Vertical Transparency Diagrams",
        body: "Hosting, data relationships, and the encrypted write path render top-to-bottom on every screen width, with diagrams capped for comfortable reading instead of horizontal sprawl.",
      },
      {
        icon: "sparkle",
        title: "Softer Light Mode And Frameless Chrome",
        body: "The light theme shifts from cool blue-white to a warm bone canvas. The sidebar and topbar drop their framing borders so the main canvas reads as one continuous surface. Type remains Young Serif, Schibsted Grotesk, and Azeret Mono — self-hosted SIL OFL.",
      },
      {
        icon: "info",
        title: "Accessible Dark Mode Contrast",
        body: "Dark theme tokens now target WCAG 2.1 AA: brighter secondary labels, a lighter accent with dark ink on filled buttons, clearer card and input borders, stronger profile and progress colors, and calendar chip text that stays readable on charcoal surfaces.",
      },
    ],
  },
  {
    version: "4.3.5",
    date: "September 2026",
    lead: "Your notification email survives a PWA clear and re-sign-in, Data & privacy saves it more reliably, and What's New now reaches brand-new accounts after onboarding.",
    highlights: [
      {
        icon: "bell",
        title: "Notification Email Sticks After Restore",
        body:
          "Re-signing in after clearing the PWA or switching devices rehydrates your saved notification address from the server and warms the field from local cache while it loads. " +
          "Budget alerts and reminder emails keep using the same inbox.",
      },
      {
        icon: "shield",
        title: "Clearer Email Editing In Data & Privacy",
        body: "The notification address validates on save, persists on blur or Enter, and shows a clear error when the server is unreachable or the address is invalid.",
      },
      {
        icon: "sparkle",
        title: "What's New After Onboarding",
        body: "Release notes now open for new accounts once the welcome modal and any guided tour finish, instead of being skipped entirely on first visit.",
      },
    ],
  },
  {
    version: "4.3.4",
    date: "September 2026",
    lead: "Built-in and custom categories now retire the same way, subcategories can be archived on their own, and archived items can be transferred onto another category without freezing the app.",
    highlights: [
      {
        icon: "tags",
        title: "Same Retire Rules For Every Category",
        body:
          "Expense, savings, and income categories — built-in or custom — delete when nothing is linked to them and archive when they have history. " +
          "Subcategories follow the same rule, so you no longer have to archive a whole parent to retire one in-use sub.",
      },
      {
        icon: "sparkle",
        title: "Transfer Archived History",
        body:
          "Move transactions from an archived category or subcategory onto any live destination, including a different type. " +
          "A progress modal shows the paced remap so a large ledger cannot stall or crash the PWA.",
      },
      {
        icon: "info",
        title: "History Stays Classified",
        body:
          "Archived categories and subcategories stay resolvable so past rows keep their type until you transfer them. " +
          "You still cannot retire the last live income or expense category.",
      },
    ],
  },
  {
    version: "4.2.4",
    date: "September 2026",
    lead: "A clearer mobile home screen, reminder emails that name your events again, and polish across Overview, Transactions, Budgets, and Data & privacy.",
    highlights: [
      {
        icon: "sparkle",
        title: "Mobile Tab Bar + More",
        body:
          "On phone and tablet portrait, five primary tabs — Overview, Schedule, Transactions, To-Do, and More — replace the old scrolling bar. " +
          "Budget, Recurring, Vehicles, Categories, Piggies, Capitals, Calculator, Insights, and Transparency live in the More sheet.",
      },
      {
        icon: "bell",
        title: "Reminder Emails Use The Event Name",
        body:
          "Schedule reminders again include the real event title in email and push, using your account notify address — " +
          "not the deprecated per-event email field.",
      },
      {
        icon: "list",
        title: "Transactions That Read In Order",
        body:
          "The Transactions list and Overview recent rows sort newest-first, including by entry time on the same day. " +
          "Category Breakdown is a responsive card grid; Budget by Category keeps status and subcategories on one row.",
      },
      {
        icon: "info",
        title: "Overview And Account Polish",
        body:
          "Overview sections use View More on the header row. Data & privacy shows Loading… while your notify email loads. " +
          "The bottom bar stays pinned while you scroll, and sidebar / tab order matches the desktop list.",
      },
    ],
  },
  {
    version: "4.1.4",
    date: "August 2026",
    lead: "Security hardening, more reliable balances and budgets, encrypted backups that include Capitals and Vehicles, and clearer transparency about what the server can see.",
    highlights: [
      {
        icon: "shield",
        title: "Stronger Defaults",
        body:
          "Security headers now cover the app document as well as API responses, push subscriptions cannot be hijacked across accounts, " +
          "and event reminders go only to your account notify email — never an arbitrary address typed on the event.",
      },
      {
        icon: "wallet",
        title: "Balances And Budgets You Can Trust",
        body:
          "Starting-mode wallet balances now include transactions older than the 36-month window, the Budgets Available header nets withdrawals " +
          "against savings deposits, and monthly events on the 31st still appear in shorter months.",
      },
      {
        icon: "download",
        title: "Backups Include Capitals And Vehicles",
        body: "Encrypted backups now carry your Capitals plans, vehicles, and fill history alongside wallets, categories, transactions, schedule, and todos.",
      },
      {
        icon: "info",
        title: "Transparency Refresh",
        body:
          "The Transparency view documents push subscriptions, budget-alert plaintext, push subprocessors, and a 15-minute cron interval — " +
          "matching what the server actually stores and schedules.",
      },
    ],
  },
  {
    version: "4.1.3",
    date: "August 2026",
    lead: "Deleting something no longer leaves money counted nowhere: assigned savings go back to their envelope, budget holds re-reserve, and a category with old history can no longer be deleted by mistake.",
    highlights: [
      {
        icon: "capital",
        title: "Deleting a Plan Returns Its Savings",
        body:
          "Deposits you assigned to a Capital plan go back to their savings envelope instead of disappearing from " +
          "both Piggies and Capitals. Deposits stranded by a plan you deleted earlier come back on their own, and the " +
          "delete confirmation now tells you how much is about to move.",
      },
      {
        icon: "budget",
        title: "Budget Holds Re-Reserve Correctly",
        body:
          "Deleting the payment logged from a scheduled event now re-reserves that event's budget hold, including " +
          "across months and when you delete a whole recurring series — cases that previously left the envelope " +
          "quietly under-reserved.",
      },
      {
        icon: "piggy",
        title: "Safer Category Deletes",
        body:
          "Whether a category counts as in use is now judged on your full history across every wallet, not just the " +
          "recent months of the wallet you happen to have open, so a savings envelope with older deposits is archived " +
          "rather than deleted. Editing a logged fuel fill also no longer unlinks its ledger entry.",
      },
    ],
  },
  {
    version: "4.1.2",
    date: "August 2026",
    lead: "Capitals now counts money you set aside and then spend only once, so a plan's Unspent falls when you pay for something out of it.",
    highlights: [
      {
        icon: "capital",
        title: "Unspent Follows Your Spending",
        body:
          "Paying a line item now draws down the savings you assigned to that plan instead of leaving them sitting there. " +
          "Plan cards show what you have set aside, what of it is still unspent, and what is still to save — figures that " +
          "previously subtracted the same money twice and under-stated how much you had left to put away.",
      },
      {
        icon: "budget",
        title: "Plans Without a Budget",
        body:
          "A plan with line items but no budget typed in now measures itself against the sum of those estimates, " +
          "so it no longer reads as Overpaid the moment you pay for anything.",
      },
    ],
  },
  {
    version: "4.1.1",
    date: "August 2026",
    lead: "Saving Insights now counts your Capitals plans alongside Piggies, you choose whether the guided tour runs, tours stop reappearing after you close them, and every button that talks to the server now looks the part while it works.",
    highlights: [
      {
        icon: "capital",
        title: "Saving Insights Includes Capitals",
        body:
          "Money assigned to a Capitals plan is still money saved, so it now counts toward your savings rate, net saving, " +
          "streak, and best month — with the split between piggies and capitals shown alongside the total. On Insights, " +
          "each plan gets its own line: what is set aside, what is left to save, the monthly pace, and whether it is " +
          "funded, on pace, or behind for its target date. Saving Insights now lives on Insights only — Piggies keeps its " +
          "totals and each card's on-track status. Piggy pace is untouched: an assigned deposit is progress on the plan, " +
          "not the piggy. (Capitals draw-down math was refined in 4.1.2.)",
      },
      {
        icon: "info",
        title: "Your Call On The Tour",
        body:
          "The first time you sign in, Hushkeibo asks whether you want the guided walk-through or would rather explore " +
          "on your own. Pick either — the answer is saved to your account, so it follows you to every device instead of " +
          "being asked again on each new browser.",
      },
      {
        icon: "sparkle",
        title: "Tours That Stay Closed",
        body:
          "Closing a tour with the X used to count for nothing: it reopened on the very next load, every time. Dismissing " +
          "a tour now settles it. The ? beside any page title still replays that view's tour whenever you want it.",
      },
      {
        icon: "shield",
        title: "Buttons That Show Their State",
        body:
          "Cancel, Delete, Revoke, and the account menu now dim properly while a request is in flight instead of looking " +
          "clickable, and buttons no longer resize when their label switches to Saving…. Long category names ellipsize " +
          "inside their chip rather than spilling out of the row.",
      },
    ],
  },
  {
    version: "4.1.0",
    date: "August 2026",
    lead: "Smoother transitions across the app, a trefoil loader, safer saves when you tap fast, and stricter dev tooling to keep the codebase lean.",
    highlights: [
      {
        icon: "sparkle",
        title: "Trefoil Loader",
        body:
          "Boot, ledger fetch, and lazy view switches now show a branded trefoil spinner instead of the hand-rolled bloom animation — " +
          "same playful wait messages, sharper visual polish.",
      },
      {
        icon: "shield",
        title: "Safer Saves",
        body:
          "Double-clicks and Enter-then-blur on budgets, expenses, events, capitals, todos, and sign-out no longer fire duplicate " +
          "requests. Buttons show Saving… or Signing Out… while a change is in flight.",
      },
      {
        icon: "info",
        title: "Dev Hygiene",
        body:
          "The repo now runs TypeScript type-checking and knip dead-code detection — run bun run typecheck and bun run knip " +
          "before shipping to catch unused exports and type errors early.",
      },
      {
        icon: "sparkle",
        title: "Unified Motion",
        body:
          "Modals, views, pickers, and charts now animate through anime.js instead of scattered CSS keyframes — " +
          "including enter and exit on dialogs. Respects your OS reduce-motion setting.",
      },
    ],
  },
  {
    version: "4.0.0",
    date: "August 2026",
    lead: 'Meet Vehicles and Fuel Insights, plus a ranked "What Stands Out" feed that forecasts and flags anomalies in Transaction Insights.',
    highlights: [
      {
        icon: "car",
        title: "Meet Vehicles",
        body:
          "Track fuel or charging costs per vehicle — car, EV, bike, or van. Log fill-ups or charges with price, quantity, " +
          "odometer, and station, and optionally link one to a real ledger transaction with Log.",
      },
      {
        icon: "car",
        title: "Fuel Insights",
        body:
          "Once a vehicle has enough fill history, see consumption vs your own baseline, price timing, running-cost " +
          "projections, and cadence — generated on the Vehicles view. EVs automatically read as kWh, charge, and kWh/100km " +
          "instead of litres and fill-ups.",
      },
      {
        icon: "sparkle",
        title: "What Stands Out",
        body:
          "A new ranked feed on Insights surfaces month-end spend forecasts with a confidence band, over-budget categories " +
          "before the month ends, unusually large charges, category spend that has drifted, and recurring charges that are " +
          "new, gone quiet, or creeping up in price.",
      },
    ],
  },
  {
    version: "3.3.1",
    date: "August 2026",
    lead: "A quieter type system shared by the app and marketing site, plus summary cards that keep large amounts readable on phones.",
    highlights: [
      {
        icon: "sparkle",
        title: "Type Refresh",
        body:
          "Headlines use Young Serif, UI copy uses Schibsted Grotesk, and amounts use Azeret Mono — " +
          "the same stack on the marketing site. Tracking is opened slightly for easier reading.",
      },
      {
        icon: "budget",
        title: "Summary Cards That Fit",
        body:
          "Summary amounts stay between 20px and 24px. On tablet and phone the grid reflows " +
          "(including five-card Budgets and Capitals rows) so 8–9 digit figures do not overflow.",
      },
    ],
  },
  {
    version: "3.3.0",
    date: "August 2026",
    lead: "Route savings to a Capital plan as Unspent, pick savings deadlines with the same calendar as Events, and cleaner category rows.",
    highlights: [
      {
        icon: "capital",
        title: "Unspent On Capitals",
        body:
          "When you add a savings deposit, optionally assign it to a Capital plan — it shows as Unspent on that plan's card " +
          "and reduces the monthly save hint. Leave it on Piggies when no plan is selected. (Draw-down math was refined in 4.1.2.)",
      },
      {
        icon: "piggy",
        title: "Piggies Vs Capitals",
        body:
          "Unassigned savings still land in Piggies as before. Capital-assigned deposits are excluded from piggy balances " +
          "so the same money is never counted twice.",
      },
      {
        icon: "sparkle",
        title: "Savings Deadline Picker + Category Layout",
        body:
          "Add Savings Category now uses the custom date picker (same as Capitals and Transactions). " +
          "Category rows in the tree use a flex layout for name, tags, and meta.",
      },
    ],
  },
  {
    version: "3.2.0",
    date: "August 2026",
    lead: "Unlock with Face ID, and the Notification menu is now Preferences.",
    highlights: [
      {
        icon: "shield",
        title: "Face ID / Touch ID Unlock",
        body:
          "Skip typing your device passphrase — enable Face ID or Touch ID for this device from Account → Preferences, " +
          "or when offered right after you unlock with your passphrase. Your passphrase is encrypted with a key tied to " +
          "the biometric check and never leaves this device.",
      },
      {
        icon: "bell",
        title: "Notification → Preferences",
        body: "The per-device Notification menu is now Preferences, home to push notifications and Face ID together.",
      },
    ],
  },
  {
    version: "3.1.2",
    date: "August 2026",
    lead: "Capitals plans get a total budget, a monthly save hint from budget minus paid, and a summary of savings across every plan.",
    highlights: [
      {
        icon: "capital",
        title: "Total Budget Per Plan",
        body:
          "Set the total budget for a Capitals plan. Paid line items count against it. The donut shows paid as a " +
          "percent of that budget — and flips to Overpaid when you spend past it. (The donut became a progress bar in 6.2.2.)",
      },
      {
        icon: "piggy",
        title: "Monthly Save + Totals",
        body:
          "With a target date, each card shows how much to save per month: (budget − paid) ÷ months left. " +
          "A new Monthly Saving summary card totals that amount across every plan. (Monthly-save math was refined in 4.1.2 and again in 6.2.2.)",
      },
    ],
  },
  {
    version: "3.0.2",
    date: "August 2026",
    lead: "Capitals uses the same date picker as Events, plus tighter mobile modal spacing.",
    highlights: [
      {
        icon: "capital",
        title: "Capitals Date Picker",
        body:
          "New and edit plan modals now use the custom calendar picker — the same one on Events " +
          "and Transactions — instead of the browser's native date field.",
      },
      {
        icon: "sparkle",
        title: "Roomier Mobile Modals",
        body:
          "On phones, every modal gets extra space under the action buttons so Cancel and Save " +
          "no longer sit flush against the screen edge.",
      },
    ],
  },
  {
    version: "3.0.1",
    date: "August 2026",
    lead: "Every reminder now also fires right at the event — plus a fix for a blank-page load.",
    highlights: [
      {
        icon: "bell",
        title: "A Reminder At The Event, Always",
        body:
          "Any event with reminders on now also sends one right at its own start — the clock " +
          "time for a timed event, or 9:00 AM on the day for an all-day one — on top of whatever " +
          "lead time you picked.",
      },
      {
        icon: "shield",
        title: "Fixed a Blank-Load Bug",
        body:
          "Some deploys of 3.0.0 could load to a blank screen. The build now always ships the " +
          "correct startup script.",
      },
    ],
  },
  {
    version: "3.0.0",
    date: "August 2026",
    lead: "Capitals: plan for the big stuff, plus subcategory breakdowns and a snappier app load.",
    highlights: [
      {
        icon: "capital",
        title: "Meet Capitals",
        body:
          "Plan for marriages, trips, loans, or anything custom with a template or a blank plan, " +
          "check off line items as paid, and log a real payment straight into your ledger.",
      },
      {
        icon: "budget",
        title: "By Category, Expanded",
        body:
          "Overview's By Category card and Transactions now break down every category into its " +
          "subcategories, with amounts and share of total.",
      },
      {
        icon: "sparkle",
        title: "Faster To Open",
        body:
          "Views now load on demand instead of all at once, so the app starts noticeably faster, " +
          "especially on a cold cache.",
      },
      {
        icon: "calendar",
        title: "New Event Picks Up Where You Left Off",
        body:
          "Select a day on the Schedule calendar first — New Event now defaults to that date " +
          "instead of always today.",
      },
    ],
  },
  {
    version: "2.0.0",
    date: "August 2026",
    lead: "Piggies: a one-glance tracker for every savings goal, plus a Saving Insights engine.",
    highlights: [
      {
        icon: "piggy",
        title: "Meet Piggies",
        body:
          "Every savings category is now a piggy with a real balance, an optional target and " +
          "deadline, and a progress ring. Subcategories show as piglets inside it.",
      },
      {
        icon: "sparkle",
        title: "Saving Insights",
        body:
          "Streaks, best months, savings rate, and pace-vs-deadline projections, generated from " +
          "your saving history and surfaced on both the Piggies and Insights views.",
      },
      {
        icon: "wallet",
        title: "Withdrawals, Properly Accounted",
        body:
          "Take money back out of a piggy without it being mistaken for income anywhere in the " +
          "app — budgets, charts, and your savings rate all account for it correctly.",
      },
      {
        icon: "budget",
        title: "Connected Everywhere",
        body:
          "Piggies link from Overview, Budgets, and Categories, and export to their own CSV " +
          "alongside your transactions, schedule, and to-do lists.",
      },
    ],
  },
  {
    version: "1.1.1",
    date: "August 2026",
    lead: "A full changelog, a type refresh, and menus that stay on screen on a phone.",
    highlights: [
      {
        icon: "sparkle",
        title: "Changelog, Not a One-Shot Note",
        body:
          "Account → What's New lists every version in one scroll. Got It stays at the bottom, " +
          "so you can close the modal without reading the whole archive.",
      },
      {
        icon: "info",
        title: "Type Refresh",
        body:
          "Headlines, body copy, and figures now use Fraunces, Inter, and Roboto Mono. The " +
          "ledger should read a little clearer on both desktop and phone.",
      },
      {
        icon: "budget",
        title: "Chart Labels Stay Inside The Circle",
        body:
          "Donut-chart totals and captions no longer spill out of the ring. Long values ellipsize " +
          "instead of colliding with the slices.",
      },
      {
        icon: "wallet",
        title: "Menus You Can Actually Reach",
        body:
          "On tablet and phone, the account, wallet, and month dropdowns now scroll inside the " +
          "panel. Sign Out and Manage Wallets no longer sit under the bottom nav.",
      },
    ],
  },
  {
    version: "1.1.0",
    date: "August 2026",
    lead: "A maintenance release: a faster Insights tab, a fixed install icon, and a squashed startup crash.",
    highlights: [
      {
        icon: "insights",
        title: "Snappier Insights",
        body:
          "The overview and spending-habit panels no longer recompute on every render. Switching " +
          "months, periods, or currency now updates only what actually changed.",
      },
      {
        icon: "shield",
        title: "Fixed a Load-Time Crash",
        body:
          "A hooks-ordering bug could crash the app right as your ledger finished loading. Fixed at " +
          "the root: the loading and loaded states now use the exact same hooks.",
      },
      {
        icon: "download",
        title: "Install Icon, Fixed",
        body:
          "The home-screen icon and splash screen were pointing at a path that didn't exist in " +
          "production. Installing Hushkeibo now shows the right icon immediately.",
      },
    ],
  },
  {
    version: "1.0.0",
    date: "August 2026",
    lead: "Hushkeibo reaches 1.0. Here is what your ledger can do now.",
    highlights: [
      {
        icon: "calendar",
        title: "A Schedule That Bends",
        body:
          "Events can span multiple days, repeat weekly or biweekly, and recurring series let you " +
          "delete just this occurrence, this and everything after, or the whole series.",
      },
      {
        icon: "wallet",
        title: "Bills Tied To Your Budget",
        body:
          "Put a hold on a budget envelope when you schedule a bill, so the money is already spoken " +
          "for. Logging the payment releases the hold and links the transaction back to the event.",
      },
      {
        icon: "bell",
        title: "Reminders Worth Reading",
        body:
          "Email reminders now carry the event name, its budget hold and your comments. All-day " +
          "events get day-of reminders, and you can switch on browser push notifications instead.",
      },
      {
        icon: "insights",
        title: "Sharper Insights",
        body:
          "The overview trend charts earnings alongside spending, hovering any point breaks the " +
          "total down by category, and spending habits highlight where the month actually went.",
      },
      {
        icon: "calculator",
        title: "Budget Calculator",
        body:
          "Build a month's budget from your own categories, see it balance against your income, " +
          "and apply it to the ledger in one step.",
      },
      {
        icon: "shield",
        title: "Private By Construction",
        body:
          "Your ledger is end-to-end encrypted in the browser before it is stored. Review active " +
          "sessions, sign out other devices, and clear everything this browser holds at any time.",
      },
      {
        icon: "download",
        title: "Yours To Take With You",
        body:
          "Export and re-import transactions, schedule and to-do lists as CSV, or take an encrypted " +
          "backup. Install Hushkeibo to your home screen and it keeps working offline for reads.",
      },
    ],
  },
];
