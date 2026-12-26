# User guide

Using Vacas as a member of a team: your profile, the calendar, absences and bank
holidays. Questions about your team's deployment, such as who can grant access or how long
data is kept, go to whoever runs it: the footer's **Contact** link reaches them, and its
**Privacy** link says what this deployment stores.

## Getting started

The first time you sign in, click **Set up profile** in the header (or the button on the home page) to pick a display name and optionally where you're based. Pick the country first: the **Region** field below it stays disabled until you do, and for the many countries whose public holidays are all nationwide it stays disabled after. Both fields are searchable, so type "astur" rather than scrolling. Picking a country and region is what tells the calendar to start tracking that region's public holidays — you don't need to ask anyone to add it first.

Below the region you can tick any **Tags** you belong to: a team, a project, a floor, whatever your team groups itself by. To add one that isn't listed, type its name and press Enter or **Add**; it's created when you save, ticked for you. Typing the name of one that exists, in any capitals, ticks that one instead. A profile carries up to 20 tags, of up to 40 characters each. A tag nobody carries any more disappears by itself.

## The calendar

Each row is a person, each column a day. The calendar opens on a period around today: from the start of the month three months back to the end of the twelfth month ahead, so an absence that runs into the next month or the new year is drawn whole. Each January's label, and the first month's, says its year, and hovering any month's label names its month and year. Months and weekdays are in English, as the rest of the app is, whatever your browser's language. The grid's top left corner, above **Team** (or the tag you're filtered to), shows which year the middle of what you see is in, and changes as you scroll. Color and pattern tell you what's going on that day:

- A **red outline** around a column marks today.
- An **amber** column marks a public holiday for one of the regions the team is in. Hover a day to see which holiday(s) apply.
- A colored block in someone's row is an absence, and its color is its type: **blue** for Vacation, **green** for Part of the day, **gray** for Other.
- A **solid** block is an absence for whole days: Vacation or Other. A **hatched** block is a Part of the day, with a start and end time.

As you scroll toward either end of the period, the calendar adds the next three months that way. A long scroll may still reach the end of what is shown; the next one goes on, since the months are added by the time the scroll comes to rest. It holds up to three years at a time; scroll on past that and the months furthest behind you are let go. Those within a year of what you are looking at are shown again without waiting if you come back to them; farther ones load again. Months that fail to load are loaded again once your next scroll comes to rest. An absence that runs on past the months shown fades toward that end, and hovering it says it continues before or after the period shown.

The arrows either side of the grid scroll it about a screen's width at a time: every click is a screen, so a double click scrolls two. Hold one down to keep scrolling until you let go.

There are no letters in the blocks. The legend under the calendar shows each color and the hatching, and hovering a block says the type in words, with the times of anything that takes part of the day. When several parts of a day share a day, hovering lists them all.

Type in the search box above the grid to find someone by name; **Ctrl K** (**⌘K** on a Mac) jumps to it from anywhere on the page, and Escape clears it. Use the **Sort** and **Filter** buttons beside it to reorder or narrow the team list. Each says what it is set to, such as "Sort: Name" or "Filter: Backend · 2 regions". The region list under **Filter** shows the places the team is actually spread across, so it grows and shrinks as people join, move, and leave. Under it, once anyone carries a tag, **Tag** shows **Everyone** and each tag: pick one to see only the people who carry it, still narrowed by the regions and the search box. The corner of the grid then names the tag instead of **Team**. The tag stays chosen in this browser, even if someone renames it, until you pick **Everyone** or nobody carries it any more.

On a window narrower than 1366 px the search box, **Sort** and **Filter** shrink to their icons so the toolbar stays on one row. Each grows back while you use it, and the search box stays open while it holds a name. Hover an icon to read what it is set to; a dot on **Sort** or **Filter** means it is set away from its default.

Your own row is marked by a bar down the left of your name and a red **You** tag after it.

Under the grid, **Find date** takes you to a day, a month or a year. Type the year first: `2027/3/15` (or `2027-03-15`) for a day, `2027/3` for a month, `2027` for a year. A month can also be its English name, in full or in three letters, alone or with a year (`March`, `Mar 2027`, `2027 March`); alone, it is the month in the year you are looking at. For today, press Enter with the field empty, or use **Find today** beside it. While you type, the field says what Enter would find, or why it would find nothing; Enter then goes there, in the months already shown if they hold it and otherwise in the months around it, a day in the middle of the view and a month or a year from its first day at the left, keeps the rows where they were, and pulses the day's column, the month's label or the year in the corner twice, unless your system asks for reduced motion. Dates written day first, such as 12/12/2026, are refused rather than guessed at, as are days that do not exist and years before 1900 or after 2999. **Ctrl G** (**⌘G** on a Mac) jumps to the field from anywhere on the page, with what it holds selected, and Escape clears it; with Shift held it is the browser's own find previous again.

**Find me** brings your own row into view: it clears the search box and the region filter, and the tag too unless you carry it, keeps your sort and the period you are looking at, scrolls to you, and pulses your row twice, unless your system asks for reduced motion. **Find today** is a find of today: today's column in the middle, in the months shown if they hold today and otherwise in the months around it, the rows where they were, and today's column pulsed twice, unless your system asks for reduced motion. It empties **Find date**, whose text no longer says what you are looking at.

**Off today** on the home page lists everyone out today: personal absences, plus anyone whose home region has a public holiday. It lists only the people the region and tag filters leave, whatever the search box holds, and while a filter is set it says so, such as "Filtered to Backend · 2 regions". Each person is marked with the same swatch as on the calendar, with the type written beside it.

## Adding, editing, and deleting an absence

- Click **+ Add absence**, or click any empty weekday in your own row to start a new absence prefilled with that date. The swatch beside **Type** shows how it will look on the calendar.
- An absence can't start or end on a Saturday or Sunday, since the calendar never shows absences there, but it can run across a weekend: a vacation from Thursday to Tuesday is one absence.
- Click one of your own absence blocks to edit its dates, type, or note — or to delete it, right from that same screen.
- An absence is on the calendar the moment you save it. There's nothing to approve: this calendar is for coordinating, and leave entitlement is your HR system's job.
- You can only add, edit, or delete absences for yourself. Everyone else's absences are visible but read-only.
- Your **note is yours**. The team sees that you're off and whether it's vacation, part of the day, or other, but nobody else ever sees what you wrote — not on the calendar, not on the admin page, and not in the audit log. There is deliberately no "sick" type: why you're away is nobody's business, so if you're ill, use **Other** for whole days or **Part of the day** for a few hours, and please keep health details out of the note.

## Bank holidays

Public holidays sync automatically, on startup and then once a week by default, for every region somebody on the team is in, plus the team's own home region. They come from the source your deployment is set up with, the public [Nager.Date](https://date.nager.at/) API unless it chose otherwise. Setting your region on your profile pulls its holidays in right away. The source may still miss a few from your specific region or city. If so, you'll need to add them yourself.

Click **+ Add bank holiday** to add a new one, or click the bank-holiday day directly to edit/delete it. Anyone can add, edit, or delete a manually-added holiday — but a holiday that came from the automatic sync can't be edited or deleted this way, since it would just come back on the next sync.

## Your profile

From the **Profile** page you can update your display name, region and tags, see your own vacation/other day totals for any year, or delete your profile entirely.

One thing worth knowing before you delete: if you're the last person in your region, that region's public holidays are removed from the calendar along with your profile, including any that were added by hand. The team's home region is never removed this way.

## Light and dark

The app follows your operating system's light or dark setting. To choose for yourself, use **System**, **Light** or **Dark** under **Appearance** on the profile page, which offers it whether or not you have set up a profile. The choice is kept in this browser only, so another browser or device starts from its own system's setting, and signing out sets it back to **System**.

## Signing out

**Sign out** in the header ends your session, including with your identity provider where it supports that, and removes everything the app kept in this browser: the cached calendar that makes the next visit instant, and your sort, filter, row-order and light or dark choices. Those are quick to set again, and on a shared computer they'd otherwise say who used it last.

## Admin

Keeping the calendar's public holidays right is everyone's job — adding, editing, and deleting a manual holiday needs no special access at all.

Beyond that, an **Admin** link appears in the header if you've been granted anything extra. The page shows only the parts you hold, so what you see there depends on what you were given:

- **Manage people** — create, edit, and delete anyone's profile, their tags included, and import a team from a CSV. **+ Add person** and a row's **Edit** open the person in a dialog. **Tags** lists every tag with how many people carry it, and renames one; a name another tag already has is refused, so two tags are never merged by accident.
- **Read reports** — everyone's vacation/other totals for a year, side by side.
- **Sync bank holidays** — re-run the automatic sync for a given year, or for a single region that failed.
- **Read the audit log** — who changed or deleted what, kept after the thing itself is gone.

The People page and the audit log have the calendar's search box, **Ctrl K** included. The People page shows each person's tags and filters by one, beside its region filter.

Ask whoever administers your identity provider if you need one of these.

## FAQ

### Why can't I add an absence?

You need a profile first — click **Set up profile** in the header.

### Why doesn't clicking a day do anything?

Only your own row's empty weekdays are clickable, to start a new absence. Other people's rows, weekends, and days that already have something on them, aren't click-to-add targets.

### Can I edit or delete someone else's absence?

No. You can only manage your own absences. Anyone can manage manually-added bank holidays, though, since those apply to the whole team.

### Who can read the note on my absence?

Only you. Everyone else sees the dates and the type — the note itself is never shown to anyone but its author, and it is never written to the audit log.

### Something disappeared from the calendar. Can I find out who removed it?

Yes, if you have audit access, or ask someone who does: deleted absences, deleted profiles, and every hand edit to a bank holiday are recorded with who did it and when.

### A public holiday for my region is missing. What do I do?

Add it manually with **+ Add bank holiday**. If your region isn't in that list at all, set it on your **Profile** first — the list only offers regions somebody on the team is in.

### Why can't I delete a bank holiday?

Only manually-added holidays can be deleted or edited. One that came from the automatic sync is locked, since editing it would just be undone the next time the sync runs.

### I set a custom sort order and now it's gone.

Custom ordering is stored in your own browser, not on the server. Clearing your browser's site data, switching devices, or signing out resets it back to the default: you first, then everyone else by name.

### Do weekends or holidays count toward my stats?

The Vacation and Other totals on your profile only count working days within the range you picked, so a week-long vacation over a weekend doesn't inflate your total.
