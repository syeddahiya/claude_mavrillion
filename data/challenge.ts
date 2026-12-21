import "server-only";
import type { Question } from "@/lib/game/types";

/**
 * Development challenge: seven original prompts about UTA. Server-only; never
 * imported by client code, and answer banks are returned only by run results
 * after round seven.
 *
 * Answer membership was checked against public sources where marked "verified"
 * (see docs/CONTENT.md). RARITY TIERS ARE PROVISIONAL judgment calls, not
 * measured player data.
 */
export const devChallenge: Question[] = [
  {
    id: "q1-buildings",
    category: "Campus buildings",
    evidence: "verified",
    prompt: "Name a building on the UTA campus.",
    answers: [
      { id: "university-center", label: "University Center", tier: "common", aliases: ["UC", "the UC"] },
      { id: "central-library", label: "Central Library", tier: "common", aliases: ["Library", "UTA Library"] },
      { id: "texas-hall", label: "Texas Hall", tier: "familiar", aliases: [] },
      { id: "maverick-activities-center", label: "Maverick Activities Center", tier: "familiar", aliases: ["MAC", "Rec Center"] },
      { id: "college-park-center", label: "College Park Center", tier: "familiar", aliases: ["CPC"] },
      { id: "nedderman-hall", label: "Nedderman Hall", tier: "uncommon", aliases: ["Nedderman"] },
      { id: "seir", label: "Science and Engineering Innovation and Research Building", tier: "uncommon", aliases: ["SEIR", "SEIR Building"] },
      { id: "preston-hall", label: "Preston Hall", tier: "rare", aliases: [] },
      { id: "ransom-hall", label: "Ransom Hall", tier: "rare", aliases: [] },
      { id: "pickard-hall", label: "Pickard Hall", tier: "exceptional", aliases: [] },
      { id: "college-hall", label: "College Hall", tier: "exceptional", aliases: [] },
      { id: "chemistry-physics", label: "Chemistry and Physics Building", tier: "exceptional", aliases: ["Chem Phys"] },
      { id: "university-administration", label: "University Administration Building", tier: "mavrillion", aliases: ["Admin Building"] },
      { id: "engineering-research", label: "Engineering Research Building", tier: "mavrillion", aliases: [] },
    ],
  },
  {
    id: "q2-geography",
    category: "Geography",
    evidence: "verified",
    prompt: "Name a street on or beside the UTA campus.",
    answers: [
      { id: "cooper", label: "Cooper Street", tier: "common", aliases: ["Cooper St", "S Cooper", "Cooper"] },
      { id: "uta-blvd", label: "UTA Boulevard", tier: "common", aliases: ["UTA Blvd"] },
      { id: "mitchell", label: "Mitchell Street", tier: "familiar", aliases: ["Mitchell St", "Mitchell"] },
      { id: "center-street", label: "Center Street", tier: "familiar", aliases: ["Center St", "S Center"] },
      { id: "spaniolo", label: "Spaniolo Drive", tier: "uncommon", aliases: ["Spaniolo St", "Spaniolo"] },
      { id: "greek-row", label: "Greek Row Drive", tier: "uncommon", aliases: ["Greek Row", "Greek Row Dr"] },
      { id: "nedderman-drive", label: "Nedderman Drive", tier: "uncommon", aliases: ["Nedderman Dr"] },
      { id: "west-street", label: "West Street", tier: "uncommon", aliases: ["West St"] },
      { id: "pecan", label: "Pecan Street", tier: "rare", aliases: ["Pecan St"] },
      { id: "summit", label: "Summit Avenue", tier: "rare", aliases: ["Summit Ave", "Summit"] },
      { id: "oak", label: "Oak Street", tier: "rare", aliases: ["Oak St"] },
      { id: "davis", label: "Davis Street", tier: "exceptional", aliases: ["Davis St"] },
      { id: "fielder", label: "Fielder Road", tier: "exceptional", aliases: ["Fielder Rd", "Fielder"] },
      { id: "border", label: "Border Place", tier: "mavrillion", aliases: ["Border Pl"] },
      { id: "speer", label: "Speer Street", tier: "mavrillion", aliases: ["Speer St"] },
    ],
  },
  {
    id: "q3-history",
    category: "History",
    evidence: "verified",
    prompt: "Name a former name of UTA or a school it grew out of.",
    answers: [
      { id: "arlington-state", label: "Arlington State College", tier: "common", aliases: ["ASC"] },
      { id: "arlington-college", label: "Arlington College", tier: "familiar", aliases: [] },
      { id: "north-texas-ag", label: "North Texas Agricultural College", tier: "uncommon", aliases: ["NTAC", "North Texas Agricultural"] },
      { id: "grubbs", label: "Grubbs Vocational College", tier: "rare", aliases: ["Grubbs"] },
      { id: "carlisle", label: "Carlisle Military Academy", tier: "exceptional", aliases: ["Carlisle Military School"] },
      { id: "arlington-military", label: "Arlington Military Academy", tier: "exceptional", aliases: [] },
      { id: "arlington-training", label: "Arlington Training School", tier: "mavrillion", aliases: [] },
    ],
  },
  {
    id: "q4-academics",
    category: "Academics",
    evidence: "verified",
    prompt: "Name a college or school at UTA.",
    answers: [
      { id: "engineering", label: "College of Engineering", tier: "common", aliases: ["Engineering"] },
      { id: "business", label: "College of Business", tier: "common", aliases: ["Business School", "Business"] },
      { id: "nursing", label: "College of Nursing and Health Innovation", tier: "familiar", aliases: ["Nursing", "College of Nursing", "CONHI"] },
      { id: "science", label: "College of Science", tier: "familiar", aliases: ["Science"] },
      { id: "liberal-arts", label: "College of Liberal Arts", tier: "familiar", aliases: ["Liberal Arts"] },
      { id: "education", label: "College of Education", tier: "uncommon", aliases: ["Education"] },
      { id: "honors", label: "Honors College", tier: "uncommon", aliases: ["Honors"] },
      { id: "cappa", label: "College of Architecture, Planning and Public Affairs", tier: "rare", aliases: ["CAPPA", "Architecture", "College of Architecture"] },
      { id: "social-work", label: "School of Social Work", tier: "rare", aliases: ["Social Work"] },
      { id: "graduate-school", label: "Graduate School", tier: "mavrillion", aliases: ["Grad School"] },
    ],
  },
  {
    id: "q5-sports",
    category: "Student life",
    evidence: "verified",
    prompt: "Name a sport UTA fields a varsity team in.",
    answers: [
      { id: "basketball", label: "Basketball", tier: "common", aliases: ["Mens Basketball", "Womens Basketball"] },
      { id: "baseball", label: "Baseball", tier: "familiar", aliases: [] },
      { id: "volleyball", label: "Volleyball", tier: "familiar", aliases: [] },
      { id: "softball", label: "Softball", tier: "familiar", aliases: [] },
      { id: "track", label: "Track and Field", tier: "uncommon", aliases: ["Track", "Track & Field"] },
      { id: "tennis", label: "Tennis", tier: "uncommon", aliases: [] },
      { id: "cross-country", label: "Cross Country", tier: "exceptional", aliases: [] },
      { id: "golf", label: "Golf", tier: "mavrillion", aliases: [] },
    ],
  },
  {
    id: "q6-housing",
    category: "Student life",
    evidence: "needs-check",
    prompt: "Name a residence hall or housing community at UTA.",
    answers: [
      { id: "kc", label: "Kalpana Chawla Hall", tier: "familiar", aliases: ["KC Hall", "KC"] },
      { id: "arlington-hall", label: "Arlington Hall", tier: "familiar", aliases: [] },
      { id: "vandergriff", label: "Vandergriff Hall", tier: "familiar", aliases: [] },
      { id: "west-hall", label: "West Hall", tier: "uncommon", aliases: ["West Campus Residence Hall"] },
      { id: "university-village", label: "University Village", tier: "uncommon", aliases: [] },
      { id: "lipscomb", label: "Lipscomb Hall", tier: "rare", aliases: ["Lipscomb"] },
      { id: "trinity", label: "Trinity Hall", tier: "rare", aliases: [] },
      { id: "timber-brook", label: "Timber Brook", tier: "mavrillion", aliases: [] },
      { id: "arbor-oaks", label: "Arbor Oaks", tier: "mavrillion", aliases: [] },
    ],
  },
  {
    id: "q7-parking",
    category: "Parking",
    evidence: "verified",
    prompt: "Name a parking lot or garage at UTA.",
    answers: [
      { id: "west-campus-garage", label: "West Campus Garage", tier: "common", aliases: [] },
      { id: "maverick-garage", label: "Maverick Parking Garage", tier: "familiar", aliases: ["Maverick Garage"] },
      { id: "college-park-garage", label: "College Park Garage", tier: "familiar", aliases: ["College Park North Garage", "College Park South Garage", "College Park Central Garage"] },
      { id: "lot-49", label: "Lot 49", tier: "uncommon", aliases: ["Parking Lot 49"] },
      { id: "lot-30", label: "Lot 30", tier: "uncommon", aliases: [] },
      { id: "lot-24", label: "Lot 24", tier: "rare", aliases: [] },
      { id: "lot-36", label: "Lot 36", tier: "rare", aliases: [] },
      { id: "lot-27", label: "Lot 27", tier: "exceptional", aliases: [] },
      { id: "lot-53", label: "Lot 53", tier: "exceptional", aliases: [] },
      { id: "lot-55", label: "Lot 55", tier: "mavrillion", aliases: [] },
      { id: "lot-56", label: "Lot 56", tier: "mavrillion", aliases: [] },
    ],
  },
];
