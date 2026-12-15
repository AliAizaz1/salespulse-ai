# SalesPulse AI: Comprehensive Project Overview & Architecture Report

> **Project Name:** SalesPulse AI (`ai-business-prospecting-platform`)  
> **Workspace Directory:** `c:\Users\Starian\Downloads\nice`  
> **Target Audience:** Digital Marketing Agencies, B2B Sales Teams, Cold Calling Reps, Freelance Consultants, Web Development Agencies, Lead Generation Specialists.  
> **Version / Status:** Full-Stack Functional Production System (Frontend: React + Vite + Tailwind CSS | Backend: Node.js + Express + TypeScript | Database: Atomic JSON Engine).

---

## 1. Executive Summary: Main Use Case & Purpose

### Kia hai yeh project? (Core Purpose)
**SalesPulse AI** aik **End-to-End Autonomous B2B Lead Generation, Cold Calling CRM aur Meeting Scheduling Platform** hai.

Iska bunyadi maqsad (Main Purpose) yeh hai ke:
1. **Local Businesses ko dhoondna (Automated Prospecting):** Kisi bhi city ya niche (jaise Dental Clinics in New York, Real Estate in Dubai, Restaurants in London) mein businesses ko automatically dhoond kar unka data nikalna.
2. **Contact Info & Intelligence Scraping:** Unke phone numbers, owner/decision-maker names, websites, aur verified emails scrape karna.
3. **AI Website Analysis & Lead Scoring:** Unki websites ko check karna (kya mobile-friendly hai? SEO theek hai? SSL hai? website modern hai ya purani?) aur unko score karna (**Hot**, **Warm**, **Low** priority).
4. **Instant Personalized Pitch Landing Pages:** AI ke zariye unke liye ready-to-send customized redesign preview pages banana.
5. **Cold Calling CRM:** In prospects ko apne dedicated Leads CRM portal mein add karke cold calling karna, call outcomes log karna (Spoke to owner, Left voicemail, Not interested, etc.), aur call notes maintain karna.
6. **Follow-ups & Email Reminders:** Follow-up calls aur reminders schedule karna jo automatic background SMTP emails ke zariye reps ko alert karti hain.
7. **Full-Featured Interactive Calendar:** Month, Week, Day aur Agenda views mein client meetings schedule karna, jisme **Double-Booking Prevention (Conflict Detection)** aur **Lead Status Synchronization** active hai.

---

## 2. Business Problem Solved (Kyun Banaya Gaya?)

Pehle sales agencies aur reps ko yeh mushkilaat hoti theen:
| Pehle Ka Manual Kaam | SalesPulse AI Ka Solution |
| :--- | :--- |
| Google Maps aur Yelp par ghanton baith kar businesses dhoondna | **Autonomous AI Discovery Engine:** Aik click par dozens of verified businesses scrape ho jati hain. |
| Emails aur phones manual copy-paste karna | **Auto Contact Extraction & Email Verification:** Phone, email, address, aur reviews aik click par CRM mein. |
| Har client ke liye alag pitch sochna | **AI Website Audit & Pitch Angle Generator:** AI khud batata hai ke client ko kya service pitch karni hai (e.g. Website Redesign, Chatbot, SEO). |
| Excel sheets mein data kho jana aur follow-ups bhool jana | **Built-in Cold Calling CRM:** Full pipeline tracking (`NEW`, `SCHEDULED`, `INTERESTED`, `TALK_LATER`, `NOT_INTERESTED`, `DNC`). |
| Duplicate meetings book hona aur ek hi waqt mein 2 clients phas jana | **Authoritative Conflict Detection Mutex:** Double-booking 100% block ho jati hai aur warning alert ata hai. |
| Meeting schedule hone ke baad status update na hona | **Automated Status Sync:** Jab follow-up book hota hai, status automatically `New` se `Scheduled` ho jata hai. |

---

## 3. End-to-End User Journey (Workflow)

```
1. Launch Search (Category + Location)
   ↓
2. Scraping & AI Discovery (Google Places, Yelp, Web Crawler)
   ↓
3. AI Lead Analysis & Scoring (Hot / Warm / Low Tiers)
   ↓
4. Prospects Directory (Review Scraped Businesses)
   ↓
5. "Add to Leads" Action
   ↓
6. Leads CRM Portal (Cold Calling Pipeline)
   ↓
7. Call Logging & Outcome Tracking (Spoke with Owner, Voicemail, etc.)
   ↓
   ├──> Book Meeting / Follow-up ──> 8. Schedule Appointment (Conflict Check + Sync Status to SCHEDULED)
   │                                   ↓
   │                                9. Interactive Calendar & SMTP Email Reminders
   │
   └──> Not Interested / DNC ────> 10. Status to DNC / Not Interested (Auto cancels reminders & blocks booking)
```

---

## 4. Key Functional Modules (Detailed Breakdown)

### Module 1: AI Search & Discovery Engine
* **Location & Niche Targeting:** User enter karta hai e.g., Category: `"Dentist"`, Location: `"Miami, FL"`, Target Count: `20`.
* **Multi-Source Scraping:**
  - Google Places API (ya simulated live crawler)
  - Yelp Fusion API
  - Direct Website Crawling (Cheerio / HTML extraction)
* **Deduplication Engine:** City, normalized phone numbers, aur normalized domain ke zariye duplicate businesses ko filter karta hai.
* **Events & Real-Time Logs:** Har search ka live event timeline banta hai (Discovered, Crawled, Verified).

### Module 2: AI Website Analysis & Opportunity Scoring
* **Website Health Check:** HTTP status, SSL security, responsive viewport, social links detection.
* **Lead Tiers:**
  - **HOT LEAD:** High rating / review count lekin website missing ya outdated hai (Highest sales conversion opportunity).
  - **WARM LEAD:** Average website, basic SEO missing.
  - **LOW LEAD:** Fully optimized existing web presence.
* **Tailored Service Recommendations:** Suggests specific high-ticket agency services (Custom AI Landing Page, Online Booking Integration, Mobile Optimization, Speed Tuning).

### Module 3: Instant Pitch Landing Page Generator
* Discovered prospect ke liye live personalized landing page preview generate karta hai (`/landing/:id`).
* Client ko call par bol sakte hain: *"Maine aapke clinic ke liye aik modern mobile landing page banaya hai, check karein: [Link]"*.

### Module 4: Cold Calling CRM (Leads Portal)
* **Status Pipeline:**
  - `NEW`: Naya lead, abhi tak follow-up schedule nahi hua.
  - `SCHEDULED`: Upcoming meeting ya call locked hai.
  - `INTERESTED`: Client interested hai (ye status appointment se overwrite nahi hota).
  - `TALK_LATER`: Client ne baad mein call karne ko kaha.
  - `NOT_INTERESTED`: Cold call reject hui.
  - `DNC (Do Not Contact)`: Client ne call karne se mana kar diya. Is par click karne se tamam pending appointments aur reminders automatically cancel ho jate hain aur future booking block ho jati hai.
* **Click-to-Call & Phone Copy:** Aik click par dialer open hota hai ya number clipboard par copy ho jata hai.
* **Call Logging System:** Outcome, duration in seconds, detailed notes, aur next action save karta hai.
* **Lead Activity Timeline:** Har action (Call Logged, Note Added, Meeting Rescheduled, Status Changed) ka permanent audit log.

### Module 5: Automated Follow-up Scheduler & SMTP Email Reminders
* **Schedule Follow-up:** Specific date, time, duration (minutes), aur timezone select kar sakte hain.
* **Deduplication:** Agar lead ka pehle se pending reminder mojood hai, to naya duplicate banane ke bajaye existing reminder update hota hai.
* **Background Scheduler Service (`scheduler.ts`):** Har minute backend cron check karta hai.
* **Nodemailer SMTP Dispatch:** Gmail App Password ya standard SMTP ke zariye user ki email (`devaliaizaz@gmail.com`) par automatic email notification bhejta hai meeting se pehle.

### Module 6: Full-Featured Interactive Calendar
* **4 Views:**
  1. **Month View:** Complete monthly grid with appointment badges and multiple-meeting indicators.
  2. **Week View:** 7-day hourly schedule with readable time slots and drag/click to schedule.
  3. **Day View:** Detailed hourly planner for the selected day.
  4. **Agenda View:** Chronological list sorted by Today, Upcoming, and Overdue appointments.
* **Double-Booking Prevention (Conflict Engine):**
  - Algorithm: `newStart < existingEnd && newEnd > existingStart`
  - Concurrency Lock: `runWithBookingLock` mutex ensures zero race conditions even if 2 users click at the same millisecond.
  - Adjacent slots allow hain (e.g. 10:00-11:00 ke foran baad 11:00-12:00).
  - Conflict popup alert: Conflicting client name, date, time range, aur timezone show karta hai.
  - **"Change Time"** button form data ko 100% preserve rakhta hai bina form clear kiye.
* **Real-Time Lead Status Synchronization:**
  - Jab lead schedule hoti hai -> `NEW` se `SCHEDULED`.
  - Jab appointment cancel ya complete ho jaye aur koi active schedule na bache -> Wapis `NEW`.
  - Sales statuses (`INTERESTED`, `NOT_INTERESTED`, `DNC`) kabhi overwrite nahi hotay.

---

## 5. Technical Stack & Architecture

```
nice/
├── data/
│   └── database.json          <-- Persistent Atomic JSON Database
├── server/
│   ├── index.ts               <-- Express server entry point (Port 5200)
│   ├── db.ts                  <-- Authoritative Database, Lock & Business Logic Engine
│   ├── types.ts               <-- Backend TypeScript interfaces & types
│   ├── routes/
│   │   └── api.ts             <-- Express API routes (Leads, Reminders, Appointments, Scraper)
│   └── services/
│       ├── crawler.ts         <-- Website scraping & HTML parsing
│       ├── gemini.ts          <-- AI analysis & pitch recommendation
│       ├── landingGenerator.ts<-- Personalized mockup landing page generator
│       ├── scheduler.ts       <-- Cron reminder dispatcher with Nodemailer
│       └── scraper.ts         <-- Google & Yelp business discovery
├── src/
│   ├── App.tsx                <-- Main React application & global state controller
│   ├── index.css              <-- Tailwind CSS & custom styling
│   ├── types.ts               <-- Frontend TypeScript definitions
│   └── components/
│       ├── LeadsCRM.tsx       <-- Cold Calling CRM Portal & Leads Table
│       ├── CalendarView.tsx   <-- Interactive Calendar (Month, Week, Day, Agenda)
│       ├── MeetingModal.tsx   <-- Schedule / Edit Meeting Modal
│       ├── MeetingDetailModal.tsx <-- View / Reschedule Appointment Modal
│       ├── ReminderModal.tsx  <-- Schedule Follow-up modal for Leads
│       ├── ConflictModal.tsx  <-- Double-booking warning alert popup
│       ├── ProspectsDirectory.tsx <-- Scraped business directory
│       ├── SearchInterface.tsx<-- Launch prospecting searches
│       └── SettingsModal.tsx  <-- API keys & SMTP settings
└── package.json               <-- Vite, React, Express, TypeScript, Tailwind
```

### Technology Matrix:
* **Frontend:** React 18, Vite 6, TypeScript, Tailwind CSS, Lucide React Icons.
* **Backend:** Node.js v24, Express v4, TypeScript (`tsx`).
* **Storage:** Atomic file-synced JSON database (`data/database.json`) with debounced in-memory caching and serialized booking locks.
* **Email Service:** Nodemailer with SSL/TLS SMTP support.
* **AI Service:** Google Gemini API / OpenAI API integration.

---

## 6. How to Run & Access the System

1. **Development Server:**
   ```bash
   npm run dev
   ```
   * Frontend: `http://localhost:3000` (or `3001`)
   * Backend API: `http://127.0.0.1:5200`
2. **Production Build:**
   ```bash
   npm run build
   ```
3. **Type-Check Verification:**
   ```bash
   npx tsc --noEmit
   ```

---

## 7. Summary / Conclusion

Yeh project aik **complete client acquisition machine** hai jo aik agency ya sales rep ke tamam steps ko automate karta hai:
**Search Businesses** -> **Audit & Score** -> **Lead CRM** -> **Cold Call** -> **Conflict-Safe Calendar** -> **Email Reminders** -> **Close Deal**.

Tamam code production-ready, type-safe, aur fully tested hai.
