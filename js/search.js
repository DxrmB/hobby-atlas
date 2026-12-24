// Search: reading what someone typed (names, everyday words, typos and whole
// sentences) and scoring each hobby against it.
import { splitSafety } from "./utils.js";
import { COMMON_WORDS } from "./common-words.js";

function splitSearchWords(text) {
  return String(text || "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

function termMatchesWordStart(term, words, rawTokens = []) {
  return words.some((w) => w.startsWith(term)) || rawTokens.some((tok) => tok.startsWith(term));
}

const searchFieldsCache = new WeakMap();

function extractHobbySearchFields(hobby) {
  const cached = hobby && searchFieldsCache.get(hobby);
  if (cached) return cached;
  const nameRaw = String(hobby?.name || "").toLowerCase();
  const nameWords = splitSearchWords(nameRaw);
  const nameTokens = nameRaw.split(/\s+/).filter(Boolean);
  const tagText = (hobby?.tags || []).join(" ").toLowerCase();
  const tagWords = splitSearchWords(tagText);
  const taglineText = String(hobby?.tagline || "").toLowerCase();
  const taglineWords = splitSearchWords(taglineText);
  const starterGear = Array.isArray(hobby?.gearTiers?.starter) ? hobby.gearTiers.starter : [];
  const otherText = [hobby?.summary, hobby?.domain, hobby?.setting, ...starterGear]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  const otherWords = splitSearchWords(otherText);
  const otherTokens = otherText.split(/\s+/).filter(Boolean);
  const fields = { nameRaw, nameWords, nameTokens, tagWords, taglineWords, otherWords, otherTokens };
  if (hobby && typeof hobby === "object") searchFieldsCache.set(hobby, fields);
  return fields;
}

// Everyday words for things the catalog names differently. Each entry is another
// way to match (whole words only), never a replacement for what was typed.
const SEARCH_SYNONYMS = {
  bike: ["cycling", "bicycle"], biking: ["cycling"], bicycle: ["cycling"],
  gym: ["strength"], lifting: ["strength"], weights: ["strength"], weightlifting: ["strength"],
  exercise: ["fitness", "strength"], workout: ["fitness", "strength", "calisthenics"], keepfit: ["fitness"],
  jog: ["running"], jogging: ["running"],
  bake: ["baking"], baking: ["bake"], cakes: ["cake"],
  cook: ["cooking"], food: ["cooking"],
  dance: ["dancing"], dancing: ["dance"],
  sing: ["singing", "choir"], singing: ["choir"],
  dnd: ["tabletop role playing"], dungeons: ["tabletop role playing"], rpg: ["tabletop role playing", "larp"],
  warhammer: ["wargaming", "miniature painting"],
  minecraft: ["video games"], gaming: ["video games"], gamer: ["video games"], fortnite: ["video games"],
  videogames: ["video games"], videogame: ["video games"], boardgames: ["board games"], boardgame: ["board games"],
  movie: ["film", "filmmaking", "cinema"], movies: ["film", "filmmaking", "movie", "cinema"],
  cinema: ["film", "movie"], films: ["film"],
  star: ["astronomy", "stargazing", "astrophotography"], stars: ["astronomy", "stargazing", "astrophotography"],
  space: ["astronomy"], stargazing: ["astronomy"],
  soccer: ["football"],
  computer: ["coding", "computing"], computers: ["coding", "computing"], programming: ["coding"], code: ["coding"],
  crafts: ["craft"], crafting: ["craft"],
  hike: ["hiking"], hill: ["hiking"], hillwalking: ["hiking"],
  jewelry: ["jewellery"], jewellery: ["jewelry"],
  maths: ["math"], math: ["maths"],
  clothes: ["sewing", "dressmaking"], animals: ["wildlife", "pet"], animal: ["wildlife", "pet"],
  pets: ["pet", "dog training", "cat training", "fishkeeping"],
  lego: ["brick"], language: ["languages"], languages: ["language"],
  sketch: ["drawing"], sketching: ["drawing"], doodle: ["drawing"], doodling: ["drawing"],
  robot: ["robotics"], robots: ["robotics"],
  gardening: ["garden"], plants: ["houseplants", "gardening"],
  fix: ["repair", "mechanics", "maintenance"], exam: ["study"], exams: ["study"],
  tyre: ["car maintenance"], tyres: ["car maintenance"], puncture: ["bicycle mechanics"],
  photo: ["photography"], photos: ["photography"], dinner: ["meals", "cooking"], dinners: ["meals", "cooking"], lunch: ["meals", "cooking"], marathon: ["running"],
  // Apps and brands the hobby names leave out.
  aeropress: ["filter coffee"], v60: ["filter coffee"], pkm: ["personal note"], cssbattle: ["css art"],
  wayback: ["old web"], antichess: ["chess variants"], leetcode: ["coding puzzles"], codeforces: ["coding puzzles"],
  drawabox: ["perspective drawing"], openstreetmap: ["armchair mapping"],
  french: ["conversational language"], spanish: ["conversational language"],
  german: ["conversational language"], italian: ["conversational language"],
};

// Words that say nothing about which hobby is wanted: "learn to sew" means "sew".
const SEARCH_FILLER = new Set([
  "a", "an", "the", "to", "of", "for", "my", "and", "some", "something", "stuff", "i", "want", "how",
  "learn", "learning", "start", "get", "into", "try", "do", "doing", "go", "going", "play", "playing",
  "make", "making", "lessons", "class", "classes", "club", "kit", "kits", "set", "sets", "hobby", "hobbies",
  "anything", "things", "thing", "today", "tonight", "now", "like", "love", "enjoy", "best", "idea", "ideas",
  "own", "better", "help", "me", "with", "on", "about", "beginner", "beginners", "kind", "sort", "teach",
]);

// Hobbies suited to an aim no name or tag spells out.
const oneOf = (...ids) => {
  const set = new Set(ids);
  return (h) => set.has(h.id);
};
const forFocus = oneOf("lichess", "juggling", "archery", "bouldering", "knitting", "crochet-amigurumi", "jigsaw-puzzles", "origami-modular", "woodworking", "drawing");
const forShy = oneOf("volunteering", "board-games", "book-clubs", "pottery", "community-gardening", "community-choir", "birdwatching", "photography", "daily-walking");
const forThrills = oneOf("rock-climbing", "surfing", "mountain-biking", "kayaking-and-canoeing", "coasteering", "skateboarding", "parkour", "karting", "canyoning", "snowboarding", "skydiving", "paragliding");
const forStrength = oneOf("strength-training", "calisthenics-skills", "bouldering", "rock-climbing", "powerlifting", "rowing", "grip-strength-training");
const forHelping = oneOf("volunteering", "befriending", "repair-cafe-fixing", "animal-rescue", "litter-picking", "community-gardening", "scout-and-guide-leading", "first-aid");
const forMeditating = oneOf("breathwork-meditation", "yoga", "tai-chi", "qigong");
const forChristmas = oneOf("card-making", "wreath-making", "home-baking", "candle-making", "chocolate-making", "knitting", "calligraphy-handlettering", "soap-and-skincare", "holiday-light-displays", "community-choir");
const forNoGarden = oneOf("herb-windowsill-gardening", "houseplants", "microgreens", "terrarium-jar", "mushroom-growing", "bonsai");
// Somewhere to put anger or spare energy.
const forLettingOff = oneOf("boxing", "kickboxing", "muay-thai", "running-c25k", "trail-running", "drums-and-percussion", "taiko-drumming", "strength-training", "swimming", "squash", "skateboarding");
const forSeaside = oneOf("surfing", "bodyboarding", "sea-fishing", "coasteering", "open-water-swimming", "snorkelling", "beachcombing", "kayaking-and-canoeing", "paddleboarding", "sailing", "sand-sculpting", "kitesurfing", "lighthouse-hunting", "tide-pool-exploring");
const forHalloween = oneOf("face-painting", "cosplay", "home-baking", "sewing", "candle-making", "holiday-light-displays");
const forTalking = oneOf("public-speaking", "improv-comedy", "debating", "volunteering", "befriending", "book-clubs", "community-choir", "pub-quizzes-trivia", "board-games");
const forSelfDefence = (h) => h.subdomain === "Martial Arts & Combat" && !/fencing|kendo|shadowbox/.test(h.id);
const isWithoutDrawing = (h) => !/draw|paint|sketch|illustrat|comic|calligraph/i.test(h.name);
const isLongSession = (h) => h.session === "half-day" || h.session === "full-day";
const isOffScreen = (h) => h.setting !== "on-screen";
// Coffee is no help to someone who is stressed or cannot settle.
const isRelaxing = (h) => h.energy === "low" && h.mentalLoad === "low" && !/coffee|espresso/.test(h.id);
// Something made by hand that can be given away, without a big outlay or a licence.
const isGift = (h) => Boolean(h.yields?.includes("give")) && h.learningCurve !== "steep" && h.cost !== "high" && !h.ageLegal
  && ["Making, Fixing & Craft", "Art, Photo & Writing", "Food & Drink", "Home, Garden & Pets"].includes(h.domain);
const isSmallSpace = (h) => h.space === "small" && h.setting !== "outdoors" && !h.location?.required;
const isLaterLife = (h) => h.learningCurve !== "steep" && h.energy !== "high" && h.cost !== "high";
const isSummer = (h) => h.setting === "outdoors" && h.learningCurve === "easy" && h.cost !== "high";
// Sitting down, quiet and tidy: for a day stuck in bed or on the sofa.
const isSickbed = (h) => isSmallSpace(h) && h.energy === "low" && h.noise === "quiet" && h.mess === "clean";
const withAnimals = (h) => h.subdomain === "Animals & Pets" || h.subdomain === "Animals Outdoors";
const isCreative = (h) => ["Art, Photo & Writing", "Making, Fixing & Craft", "Music & Performance"].includes(h.domain);
// Away from the house: outside, or somewhere to go.
const isOut = (h) => (h.setting === "outdoors" || Boolean(h.location?.required)) && h.learningCurve !== "steep" && h.cost !== "high";
const forDates = oneOf("home-cooking", "pottery", "salsa-dancing", "swing-and-lindy-hop", "board-games", "hiking", "sushi-making", "astronomy-telescope", "ten-pin-bowling", "geocaching", "bouldering");
const forParties = oneOf("board-games", "game-night-hosting", "pub-quizzes-trivia", "quiz-setting", "tabletop-role-playing", "cornhole", "classic-card-games");
const forSleepovers = oneOf("board-games", "classic-card-games", "home-baking", "face-painting", "nail-art", "diy-skincare", "origami-modular", "karaoke");
const forPlayingTogether = oneOf("playing-in-a-band", "community-choir", "hand-drums", "ukulele-guitar", "taiko-drumming", "musical-theatre", "drums-and-percussion", "bass-guitar");
const forShowingOff = oneOf("magic-and-cardistry", "juggling", "yoyo-modern", "kendama", "diabolo", "coin-rolling", "pen-spinning", "card-sleights", "speedcubing");
const forUnusual = oneOf("beachcombing", "magnet-fishing", "mudlarking", "lockpicking-locksport", "lighthouse-hunting", "moss-lichen-spotting", "worm-farming", "urban-exploration", "geocaching", "kendama");
const forHelpingAnimals = oneOf("animal-rescue", "volunteering", "wildlife-gardening", "bee-hotels");
const forReflexes = oneOf("juggling", "table-tennis", "badminton-casual", "kendama", "diabolo", "yoyo-modern", "pen-spinning", "archery");
// Small jobs for the hands that leave your eyes mostly free.
const forBusyHands = oneOf("knitting", "crochet-amigurumi", "cross-stitch", "embroidery", "macrame", "needle-felting", "spinning-yarn", "paracord-weaving", "coin-rolling", "pen-spinning");
const forTableGames = oneOf("board-games", "boardgame-club-meetup", "classic-card-games", "tabletop-role-playing", "escape-rooms", "puzzle-hunts", "trading-card-games", "miniature-wargaming", "geocaching", "game-night-hosting");
const forGroupNights = oneOf("board-games", "game-night-hosting", "quiz-setting", "cornhole", "classic-card-games", "geocaching", "escape-rooms", "improv-comedy", "campfire-cooking", "scout-and-guide-leading");
const isInstrument = oneOf("ukulele-guitar", "piano-keyboard", "electric-guitar", "classical-guitar", "bass-guitar", "violin", "flute", "drums-and-percussion", "harmonica-tin-whistle", "kalimba", "recorder", "accordion", "bagpipes", "banjo", "bodhran", "brass-instruments", "cajon", "cello", "clarinet", "double-bass", "hand-drums", "handpan", "harp", "lap-steel-guitar", "mandolin", "melodica", "ocarina", "organ", "saxophone", "steel-pan", "taiko-drumming", "trombone", "viola");
// Irish counties and towns: they say where you are, not what you want.
const PLACES = "donegal|letterkenny|derry|antrim|armagh|fermanagh|tyrone|belfast|dublin|cork|galway|limerick|waterford|kerry|clare|mayo|sligo|leitrim|roscommon|cavan|monaghan|louth|meath|westmeath|longford|offaly|laois|kildare|wicklow|wexford|carlow|kilkenny|tipperary";
const forPuzzling = oneOf("lichess", "crosswords", "logic-puzzles", "variant-sudoku", "nonograms", "logic-grid-puzzles", "daily-word-puzzles", "mechanical-puzzles", "puzzle-hunts");
const isForHurtArm = (h) => h.energy === "low" && (h.setting === "on-screen" || h.domain === "Watching & Reading");

// Whole searches that describe a wish rather than a name.
const SEARCH_WISHES = {
  sleepover: forSleepovers,
  sleepovers: forSleepovers,
  free: (h) => h.cost === "free",
  "for free": (h) => h.cost === "free",
  "no money": (h) => h.cost === "free",
  "with no money": (h) => h.cost === "free",
  "without money": (h) => h.cost === "free",
  cheap: (h) => h.cost === "free" || h.cost === "low",
  "at home": (h) => !h.location?.required && h.setting !== "outdoors",
  indoors: (h) => h.setting === "indoors",
  outdoors: (h) => h.setting === "outdoors",
  outside: (h) => h.setting === "outdoors",
  "with friends": (h) => h.social === "group",
  friends: (h) => h.social === "group",
  alone: (h) => h.social === "solo",
  solo: (h) => h.social === "solo",
  relax: isRelaxing,
  relaxing: isRelaxing,
  calm: isRelaxing,
  chill: isRelaxing,
  tired: isRelaxing,
  knackered: isRelaxing,
  exhausted: isRelaxing,
  angry: forLettingOff,
  anger: forLettingOff,
  frustrated: forLettingOff,
  hyper: forLettingOff,
  halloween: forHalloween,
  seaside: forSeaside,
  offline: isOffScreen,
  weekend: isLongSession,
  easy: (h) => h.learningCurve === "easy",
  music: (h) => h.subdomain === "Music",
  quiet: (h) => h.noise === "quiet",
  creative: isCreative,
  animals: withAnimals,
  animal: withAnimals,
  adhd: forFocus,
  focus: forFocus,
  concentrate: forFocus,
  concentration: forFocus,
  shy: forShy,
  adrenaline: forThrills,
  thrill: forThrills,
  adventure: forThrills,
  stronger: forStrength,
  meditate: forMeditating,
  meditation: forMeditating,
  sport: (h) => h.domain === "Sport & Fitness",
  sports: (h) => h.domain === "Sport & Fitness",
  craft: (h) => h.domain === "Making, Fixing & Craft",
  crafts: (h) => h.domain === "Making, Fixing & Craft",
  stressed: isRelaxing,
  anxious: isRelaxing,
  anxiety: isRelaxing,
  retired: (h) => isLaterLife(h),
  retirement: (h) => isLaterLife(h),
  pensioner: (h) => isLaterLife(h),
  christmas: forChristmas,
  xmas: forChristmas,
  summer: (h) => isSummer(h),
  apartment: (h) => isSmallSpace(h),
  couple: (h) => isCompany(h),
  couples: (h) => isCompany(h),
  depressed: (h) => isGentle(h),
  depression: (h) => isGentle(h),
  lonely: (h) => isSociable(h),
  loneliness: (h) => isSociable(h),
  insomnia: (h) => isWindDown(h),
  teenager: (h) => !h.ageLegal?.minAge && h.learningCurve !== "steep",
  teenagers: (h) => !h.ageLegal?.minAge && h.learningCurve !== "steep",
};

// Phrases inside a longer search that describe what is wanted ("free to do outside").
// Each is checked against a hobby's own fields; the words left over are searched as usual.
const isHome = (h) => !h.location?.required && h.setting !== "outdoors";
// Small, cheap, easy things for a low day.
const isGentle = (h) => h.learningCurve === "easy" && h.energy !== "high" && (h.cost === "free" || h.cost === "low");
const isSociable = (h) => h.social === "group" && h.learningCurve !== "steep" && h.cost !== "high";
// Not food or drink (coffee) and not garden jobs: things to do sitting down before bed.
const isWindDown = (h) => isRelaxing(h) && isHome(h) && h.setting !== "on-screen" && h.noise === "quiet" && h.mess !== "messy"
  && h.domain !== "Food & Drink" && h.domain !== "Home, Garden & Pets";
const isCompany = (h) => h.social !== "solo" && h.learningCurve !== "steep" && h.setting !== "on-screen";
const isForChildren = (h) => h.learningCurve === "easy" && !h.ageLegal?.minAge && h.cost !== "high" && !splitSafety(h.summary).note
  && !/coffee|espresso/.test(h.id);
const isActive = (h) => ["Sport & Fitness", "Dance & Circus", "Outdoors & Nature"].includes(h.domain)
  && (h.energy === "high" || (h.energy === "medium" && h.domain !== "Outdoors & Nature"));
const PHRASE_WISHES = [
  [new RegExp(`\\b(things?|stuff|what)( is there)? to do (in|around|near) (county |co )?(${PLACES})\\b`), isOut],
  [new RegExp(`\\b(in|around|near) (county |co )?(${PLACES})\\b`), () => true],
  [/\bas an? (adult|grown ?up)\b/, () => true],
  [/\b((something|things?) (for|to keep) )?(my )?(hands busy|(for|with) my hands (while|when|watching))( (while|when))?( i am| im)?( (watch(ing)?|listening to))?( the)?( (tv|telly|television|films?|movies?|podcasts?))?\b/, forBusyHands],
  [/\b(while|when)( i am| im)? watching( the)? (tv|telly|television|films?|movies?)\b/, forBusyHands],
  [/\b(((i )?(like|love) )?(video ?)?(gam(ing|es?)|gamer)( but)? (not on|without|off|away from)( a| the)? screens?|screen ?free (games|gaming))\b/, forTableGames],
  [/\b((stop|quit|less|instead of|cut down on)( doom)? ?scrolling|doom ?scrolling|screen time|(addicted to|off) my phone)\b/, (h) => h.setting !== "on-screen" && h.learningCurve === "easy"],
  [/\b((study|revision|homework) breaks?( ideas?)?|breaks? (from|between) (study(ing)?|revision|homework))\b/, (h) => h.learningCurve === "easy" && (h.session === "flexible" || h.session === "short") && !h.location?.required && h.setting !== "on-screen"],
  [/\b((i )?sit(ting)?( down)?( at (a |my )?(desk|computer))?( all day)|sit(ting)? at (a |my )?(desk|computer)|(desk|office) job)\b/, isActive],
  [/\b(youth (group|club)s?|scout (troop|group|night)|ice ?breakers?)\b/, forGroupNights],
  [/\b(without|not) (annoying|disturbing|bothering|waking)( up)?( (the|my))?( (neighbou?rs|family|flatmates?|housemates?|parents|anyone|people|baby|everyone|house))?\b/, (h) => (h.subdomain === "Music" ? h.noise !== "loud" : h.noise === "quiet")],
  [/\b(quiet|silent)( musical)? instruments?\b/, (h) => isInstrument(h) && h.noise !== "loud"],
  [/\b((play|learn)(ing)? )?(an |a )?(musical )?instruments?\b(?! making)/, isInstrument],
  [/\b((when|while) )?(my |the )?(baby|toddler)s?( is| are)?( having)?( a)? ?(naps?|napping|nap ?time|sleeps?|sleeping|asleep)\b/, (h) => isHome(h) && h.noise === "quiet" && h.mess !== "messy" && h.session !== "half-day" && h.session !== "full-day"],
  [/\b(grand(son|daughter|child|children|kids?)|niece|nephew)s?\b/, (h) => isCompany(h) && isForChildren(h)],
  // "I broke my leg" is about sitting still, not about money.
  [/\b(broke(n)?|sprained|fractured|twisted)( (my|a|his|her|their))? (leg|foot|ankle|knee|hip)\b/, isSickbed],
  [/\b((make|making)( (something|stuff|a present|a gift))? for (my |a )?(girlfriend|boyfriend|partner|wife|husband|mum|mom|mam|dad|parents?|friends?|gran(dad|pa|ma|mother|father)?|granny|nan|brother|sister|teacher))\b/, isGift],
  [/\b(((first )?date( night)?( ideas?)?)|for (a )?date)\b/, forDates],
  [/\b((party|group) games?|games? (for|with) (a )?(party|group)|group of (friends|people|mates)|games? night)\b/, forParties],
  [/\b(for (two|2)( people)?|(two|2) people)\b/, (h) => isCompany(h)],
  [/\b(sleepovers?)( ideas?)?\b/, forSleepovers],
  [/\b(play(ing)? music (with (other )?(people|others|friends)|together)|(join|start)(ing)? a band)\b/, forPlayingTogether],
  [/\b((get(ting)? )?out of (the |my )?house|get(ting)? out( and about| more)|leave the house)\b/, isOut],
  [/\b(sunny (day|weekend|afternoon|evening)s?|when (its|it is) sunny)\b/, isSummer],
  [/\b(power ?cut|(no|without) (electricity|power))\b/, (h) => isSmallSpace(h) && h.setting !== "on-screen" && h.domain !== "Food & Drink"],
  [/\b(road ?trip|(long )?(car|train|bus|plane) (journey|ride|trip)s?)( with (the |my )?(kids|children))?\b/, (h) => Boolean(h.onTheGo)],
  [/\b((little|younger|small|baby) (brother|sister|cousin|sibling)s?)\b/, isForChildren],
  [/\b((bad|sore|dodgy|weak) (knees?|back|hips?|joints?|shoulders?|ankles?)|arthritis)\b/, (h) => h.energy === "low"],
  [/\b(broken? (my )?(arm|wrist|hand|finger)|(sprained|fractured)( (my|a))? (arm|wrist|hand|finger)|broke (a )?(arm|wrist|hand|finger)|(arm|wrist|hand) in a (cast|sling))\b/, isForHurtArm],
  [/\b((in|at) (the )?hospital|(after|recovering from)( an?| my)? (surgery|operation)|recovering)\b/, isSickbed],
  [/\b(help(ing)?( the)? animals|work(ing)? with animals|animal (charity|welfare))\b/, forHelpingAnimals],
  [/\b(hand[- ]?eye( coordination| co ordination)?|reflexes)\b/, forReflexes],
  [/\b(brain (training|teasers?|games?)|(keep|train)(ing)? (my )?(brain|mind)( (sharp|busy|active))?)\b/, forPuzzling],
  [/\b(impress(ive)?( (people|friends|my friends))?|party tricks?|show(ing)? off)\b/, forShowingOff],
  [/\b((unusual|weird|unique|odd|niche) (hobby|hobbies)|something (unusual|weird|unique))\b/, forUnusual],
  [/\b(popular|trending|common)( (hobby|hobbies))?\b/, (h) => (h.popularity || 0) >= 1],
  [/\bin my (bed)?room\b/, (h) => isSmallSpace(h)],
  // Weather first, so "a wet weekend" is about the rain and not the weekend.
  [/\b((wet|rainy|miserable) (day|weekend|afternoon|evening|sunday|saturday)s?|(when )?(its |it is )?raining|when (its|it is) wet)\b/, (h) => h.setting === "indoors"],
  [/\b((for|on|at) (the |a )?weekends?|this weekend|weekend hobby)\b/, isLongSession],
  [/\b(screen ?free|offline|(with )?(no|without) (the )?(internet|wifi|wi fi|data|signal))\b/, isOffScreen],
  [/\b((near|by|at|beside|next to) the (sea|beach|coast)|(at )?the seaside|seaside)\b/, forSeaside],
  [/\bself ?defen[cs]e\b/, forSelfDefence],
  [/\b(but (i )?(cant|cannot) (draw|paint)( well)?|(cant|cannot) (draw|paint)( well)? but|(bad|rubbish|useless) at (drawing|painting|art))\b/, isWithoutDrawing],
  [/\b(get(ting)? better at (talking|speaking)( to (people|others|strangers))?|talking to (people|strangers)|social skills|small talk|(more )?confiden(t|ce))\b/, forTalking],
  [/\b(anger( management)?|angry|frustrated|annoyed|raging|let(ting)? off steam|hyper|(too much|burn(ing)? off|loads of) energy)\b/, forLettingOff],
  [/\b((no|low) energy|tired( out)?|knackered|exhausted|shattered|wrecked)\b/, isRelaxing],
  [/\bhalloween\b/, forHalloween],
  [/\b(waiting room|(while )?waiting( around)?|in a queue|lunch ?break)\b/, (h) => Boolean(h.onTheGo)],
  [/\bfor (my |a |the )?(mum|mom|mam|dad|gran(dad|pa|ma|mother|father)?|granny|nan|boyfriend|girlfriend|partner|wife|husband|brother|sister|friend|teacher)s? (birthday|bday)\b/, isGift],
  // Who it is for by sex narrows nothing, and "men" must not match "mending".
  [/\bfor (men|women|guys|girls|boys|lads|blokes|him|her|a (man|woman|guy|girl|boy|lad))\b/, () => true],
  // Checked first: "no space" and "without a garden" say where you live, not what to leave out.
  [/\b((small|tiny|shared|little) (flat|apartment|room|house|space|bedroom)|(no|not much|little) (space|room)( at home)?|apartment|bedsit|dorm)\b/, isSmallSpace],
  [/\b(garden(ing)? (without|with no|no) (a |any )?garden|(without|with no|no|dont have( a)?) garden)\b/, forNoGarden],
  [/\b(presents?|gifts?)( ideas?)?( (for|to make( for)?)( (my|a|the))? (mum|mom|mam|dad|parents?|friends?|gran(d(ad|pa|ma|mother|father|parents))?|granny|nan|boyfriend|girlfriend|partner|wife|husband|brother|sister|teacher|someone))?\b/, isGift],
  [/\b((i am|im) )?(retired|retirement|pensioner|elderly|old (people|person|folks?)|older (people|person|adults?)|seniors)\b/, isLaterLife],
  [/\b(christmas|xmas)\b/, forChristmas],
  [/\b((in|for|over|during) )?(the )?summer( holidays?)?\b/, isSummer],
  [/\b((on|over) )?(a |my )?(holidays?|vacation)\b(?! light)/, (h) => Boolean(h.onTheGo)],
  [/\b((stuck|laid up) (inside|in bed|at home)( (and )?(sick|ill))?|sick(?! of)|(am|im|feeling) ill|in bed|bed ?bound|broken (leg|foot|ankle))\b/, isSickbed],
  [/\b(new (in|to) (town|the area|the city|here)|just moved( here)?|moved (to a new (town|city|area)|here))\b/, (h) => isSociable(h)],
  [/\b((for )?(a )?couples?)\b/, (h) => isCompany(h)],
  // Where and how old: they narrow nothing, and must not be searched as words.
  [/\b(near (me|us|here)|nearby|around here|close to (me|us)|in my area)\b/, () => true],
  [/\b(at|aged) (1[89]|[2-9]\d)\b/, () => true],
  [/\bchang(e|ing) (a |the |my )?(flat )?(?=(tyres?|tires?|oil|wheel)\b)/, () => true],
  [/\b(for free|free|(with )?no money|without (spending|money)( any)?( money)?|costs? nothing|(?<!(phone|screen|laptop|it) )broke(?! (my|a|an|the|his|her|their|down|up|it))|skint)\b/, (h) => h.cost === "free"],
  [/\b(cheap|inexpensive|low cost|not (too )?expensive|on a budget)\b/, (h) => h.cost === "free" || h.cost === "low"],
  [/\b(no car|without a car|(dont|cant) drive)\b/, (h) => h.needsCar !== true],
  [/\b(less|off|away from|cut down on|limit)( my| the)?( time)?( on)?( my| the)? (phone|screens?|computer)( time)?\b/, (h) => h.setting !== "on-screen"],
  [/\b(adhd|(cant|help( me)?( to)?) (concentrate|focus)|concentrate|concentration|focus(ing)?)\b/, forFocus],
  [/\b(shy|introvert(ed)?|social(ly)? (anxious|anxiety|awkward))\b/, forShy],
  [/\b(adrenaline( rush)?|thrill(s|ing)?|adventur(e|ous))\b/, forThrills],
  [/\b((get(ting)?|be|become|becoming) stronger|build(ing)? (some )?muscles?)\b/, forStrength],
  [/\b(help(ing)? (other )?(people|others)|giv(e|ing) back|good cause|charity)\b/, forHelping],
  [/\b(no friends|lonely|loneliness)\b/, isSociable],
  [/\b((cant|cannot|can not|trouble|help( me)?( to)?) (get to |fall )?(a)?sleep(ing)?|fall(ing)? asleep|insomnia|before bed(time)?|wind(ing)? down)\b/, isWindDown],
  [/\b((make|making|earn|earning)( some| extra| a bit of)? (money|cash)|sell(ing)?( (things|stuff|what))?( (i|you) (can )?(make|made))?|side hustle)\b/, (h) => Boolean(h.yields?.includes("give"))],
];

// What "not ...", "no ...", "I hate ..." and the like can rule out.
const NOT_WISHES = [
  [/^(outside|outdoors?)$/, (h) => h.setting !== "outdoors"],
  [/^(inside|indoors?)$/, (h) => h.setting !== "indoors"],
  [/^(sports?|sporty)$/, (h) => h.domain !== "Sport & Fitness"],
  [/^(screens?|computers?|phones?|online)$/, (h) => h.setting !== "on-screen"],
  [/^(messy|mess)$/, (h) => h.mess === "clean"],
  [/^(loud|noisy|noise)$/, (h) => h.noise !== "loud"],
  [/^(people|groups?|others|teams?|crowds?|social|socialising|talking|speaking|chatting)$/, (h) => h.social !== "group"],
  [/^(expensive|pricey|dear)$/, (h) => h.cost === "free" || h.cost === "low"],
  [/^(hard|difficult|complicated)$/, (h) => h.learningCurve !== "steep"],
  [/^(exercise|sweating|sweat|physical|strenuous|active|tiring)$/, (h) => h.energy === "low"],
  [/^(driving|car)$/, (h) => h.needsCar !== true],
];
// "no idea what to do" rules nothing out.
const NOT_IGNORED = new Set(["sure", "idea", "clue", "know", "one", "point", "problem", "matter", "much", "really", "fun", "bored", "what", "how"]);
const NOT_PHRASE = /\b(?:not|no|without|never|isnt|hate|hates|hating|dislike|avoid(?:ing)?|away from|sick of|rather not|cant stand|(?:dont|do not) (?:like|want|enjoy))(?: (?:a|an|the|any|too|so|very|much|to|be|being|into|doing|do|go|going|playing|play|involve|involves|involving|with|on|in|of))* ([\p{L}\p{N}]+)(?![\p{L}\p{N}])/u;
const NOT_ALSO = /^ (?:or|nor) (?:(?:a|an|the|any|too) )?([\p{L}\p{N}]+)(?![\p{L}\p{N}])/u;

function ruleOut(word) {
  const known = NOT_WISHES.find(([re]) => re.test(word));
  if (known) return known[1];
  const forms = searchWordForms(word);
  return (h) => {
    const f = extractHobbySearchFields(h);
    return !hasForm(f.nameWords, forms) && !hasForm(f.tagWords, forms);
  };
}

// Takes every "not ..." out of the sentence, with what each one rules out.
function readRuledOut(input) {
  let text = input;
  const tests = [];
  for (let found = NOT_PHRASE.exec(text); found; found = NOT_PHRASE.exec(text)) {
    let end = found.index + found[0].length;
    const word = found[1];
    if (!NOT_IGNORED.has(word)) {
      tests.push(ruleOut(word));
      for (let more = NOT_ALSO.exec(text.slice(end)); more && NOT_WISHES.some(([re]) => re.test(more[1])); more = NOT_ALSO.exec(text.slice(end))) {
        tests.push(ruleOut(more[1]));
        end += more[0].length;
      }
    }
    text = `${text.slice(0, found.index)} ${text.slice(end)}`;
  }
  return { text, tests };
}

const SENTENCE_WISHES = [
  [/\b(can we|we can|we could|could we)( all)?( do)?( together)?\b|\bto do together\b/, (h) => h.social !== "solo"],
  [/\b(on )?(a )?(monday|tuesday|wednesday|thursday|friday|saturday|sunday) (night|evening)s?\b/, (h) => isHome(h) && h.session !== "half-day" && h.session !== "full-day"],
  [/\b(grand(ad|pa|ma|mother|father|parents?)|gran|granny|nan)\b/, isLaterLife],
  [/\b(depress(ed|ion)|feeling (low|down|sad)|low mood)\b/, isGentle],
  [/\b((with|for) (my |a )?(dad|mum|mom|mam|parents?|girlfriend|boyfriend|partner|wife|husband|brother|sister|family|gran|grand(ad|pa|ma|mother|father|parents)|granny|nan|son|daughter)|as a couple)\b/, isCompany],
  [/\b(for|with) (my |a |the )?(kids?|children|child|toddlers?)\b/, isForChildren],
  [/\b(at night( ?time)?|(for |in the )?night ?time|for night|late( at night)?|in the evenings?|evenings?|after (work|school|dark|dinner|tea)|when (its|it is) dark)\b/, (h) => (isHome(h) && h.session !== "half-day" && h.session !== "full-day") || /night|star/i.test(h.name)],
  [/\b(in (the )?|for (the )?)?winter\b/, (h) => h.setting !== "outdoors" && h.weather !== "fair-weather"],
  [/\b(outside|outdoors?|(in the )?fresh air)\b/, (h) => h.setting === "outdoors"],
  [/\b(indoors?|inside|(on a )?rainy days?)\b/, (h) => h.setting === "indoors"],
  [/\bat home\b/, isHome],
  [/\b(with (my )?(friends|mates)|with (other )?people|with others|meet(ing)? (new )?people|mak(e|ing) (new )?friends)\b/, (h) => h.social === "group"],
  [/\b(on my own|by myself|alone|solo)\b/, (h) => h.social === "solo"],
  [/\b(relax(ing)?|calm(ing)?|chill(ing)?|unwind|de ?stress|(?<!exams? )stress(ed)?( out| relief)?|anxious|anxiety)\b/, isRelaxing],
  [/\b(creative|artistic|mak(e|ing) (things|stuff)|with my hands|hands[- ]on)\b/, isCreative],
  [/\b(get(ting)? (fit(ter)?|in shape)|keep(ing)? fit|fit|fitness|active|exercise|lose weight)\b/, isActive],
  [/\b(easy|simple)\b/, (h) => h.learningCurve === "easy"],
  [/\bquiet\b/, (h) => h.noise === "quiet"],
  [/\b(animals?|pets?)\b/, withAnimals],
  [/\bexperiments?\b/, (h) => h.domain === "Science"],
  [/\b(in|on) (the )?water\b/, (h) => Boolean(h.tags?.includes("water")) || h.subdomain === "Water, Snow & Mountain"],
];

// "20 euro", "under 50" and "15 year old" carry a number that sets the test.
const NUMBER_WISHES = [
  [/\bwith (?:my |a |our )?(?:[1-9]|1[0-2]) (?:year|yr)s? ?old\b/, () => (h) => isForChildren(h) && h.social !== "solo"],
  [/\b(?:who is|who are|aged) (?:6[5-9]|[7-9]\d)\b/, () => isLaterLife],
  [/\b(?:(?:under|less than|up to|only) (?:euro )?(\d{1,4})(?: euros?| eur)?|euro (\d{1,4})|(\d{1,4}) (?:euros?|eur))(?![\p{L}\p{N}])/u,
    (most) => (h) => h.costBreakdown?.startupEurMin <= most && (h.costBreakdown?.monthlyEurMin || 0) <= most],
  [/\b(?:kid|child|son|daughter|brother|sister|niece|nephew|toddler|little one)s?(?: who)?(?: is| are| aged)? (\d{1,2})(?![\p{L}\p{N}])/u,
    (age) => (age < 13 ? isForChildren : (h) => (h.ageLegal?.minAge || 0) <= age && h.learningCurve !== "steep")],
  [/\b(?:(\d{1,2}) (?:year|yr)s? ?old|(?:im|i am|aged) (1[0-7])|teen(?:ager)?s?()) ?\b/,
    (age) => (age && age < 13 ? isForChildren : (h) => (h.ageLegal?.minAge || 0) <= (age || 15) && h.learningCurve !== "steep")],
];

// Words that only hold a sentence together.
const SENTENCE_FILLER = new Set([
  ...SEARCH_FILLER, "that", "thats", "is", "are", "im", "me", "we", "us", "need", "would", "like", "love", "can", "could",
  "should", "with", "on", "in", "at", "but", "or", "new", "good", "nice", "fun", "activity", "activities", "find", "looking",
  "more", "bit", "really", "very", "also", "way", "ways", "what", "where", "which", "out", "when", "am", "be", "it", "its",
  "dont", "have", "got", "just", "not", "too", "spend", "spending", "money", "pastime", "pastimes", "beginner", "feel",
  "girl", "boy", "lad", "guy", "woman", "man", "person", "night", "time", "student", "students",
  "who", "someone", "somebody", "likes", "loves", "hes", "shes", "he", "she", "they", "them", "lot", "lots",
  "together", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
]);

// What a sentence asks for, or null when it is one word or names no wish.
// `never` holds what was ruled out ("not outdoors"), which always applies.
function readSentence(q) {
  const plain = q.replace(/€/g, " euro ").replace(/['’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
  let text = ` ${plain} `;
  if (plain.split(" ").length < 2) return null;
  const wishes = [];
  const take = (re, test) => {
    wishes.push(test);
    text = text.replace(new RegExp(re.source, `g${re.unicode ? "u" : ""}`), " ");
  };
  for (const [re, make] of NUMBER_WISHES) {
    const found = re.exec(text);
    if (found) take(re, make(Number(found.slice(1).find(Boolean)) || 0));
  }
  for (const [re, test] of PHRASE_WISHES) if (re.test(text)) take(re, test);
  const ruled = readRuledOut(text);
  text = ruled.text;
  for (const [re, test] of SENTENCE_WISHES) if (re.test(text)) take(re, test);
  if (!wishes.length && !ruled.tests.length) return null;
  return { wishes, never: ruled.tests, rest: text.split(" ").filter((w) => w && !SENTENCE_FILLER.has(w)) };
}

// The word itself and its everyday endings: run/running, bake/baking, hobby/hobbies.
function searchWordForms(word) {
  const stems = [word];
  if (word.length > 3 && word.endsWith("ies")) stems.push(`${word.slice(0, -3)}y`);
  else if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) stems.push(word.slice(0, -1));
  const forms = new Set();
  for (const s of stems) {
    for (const form of [s, `${s}s`, `${s}es`, `${s}ing`, `${s}${s.slice(-1)}ing`]) forms.add(form);
    if (s.endsWith("e")) forms.add(`${s.slice(0, -1)}ing`);
  }
  return forms;
}

// Each typed word becomes a slot: how it was typed, plus other words that count.
function searchSlots(terms) {
  return terms.map((term) => ({
    term,
    forms: searchWordForms(term),
    alts: (Object.hasOwn(SEARCH_SYNONYMS, term) ? SEARCH_SYNONYMS[term] : [])
      .map((alt) => alt.split(" ").map(searchWordForms)),
  }));
}

const hasForm = (words, forms) => words.some((w) => forms.has(w));

// Name hits outrank tag hits, which outrank tagline and summary/domain/gear hits.
// `useAlts` lets synonyms fill a slot; a strict slot needs a whole word outside the name.
function searchTier(f, q, slots, useAlts) {
  if (q && f.nameRaw === q) return 6;
  const fill = (slot, words, tokens, loose) => hasForm(words, slot.forms)
    || (loose && termMatchesWordStart(slot.term, words, tokens))
    || (useAlts && slot.alts.some((alt) => alt.every((forms) => hasForm(words, forms))));
  if (slots.every((s) => fill(s, f.nameWords, f.nameTokens, true)) || (q && f.nameRaw.startsWith(q))) {
    return slots.every((s) => hasForm(f.nameWords, s.forms) || (useAlts && s.alts.length)) ? 5 : 4.5;
  }
  const levels = [
    [3, f.tagWords, f.tagWords],
    [2, f.taglineWords, []],
    [1, f.otherWords, f.otherTokens],
  ];
  const words = [...f.nameWords];
  const tokens = [...f.nameTokens];
  for (const [tier, more, moreTokens] of levels) {
    words.push(...more);
    tokens.push(...moreTokens);
    if (slots.every((s) => fill(s, words, tokens, !s.strict))) return tier;
  }
  return 0;
}

// Direct matches first; a synonym hit ranks just below a direct one.
function searchScoreSlots(hobby, q, slots) {
  if (!slots.length) return 0;
  const f = extractHobbySearchFields(hobby);
  const direct = searchTier(f, q, slots, false);
  if (!slots.some((s) => s.alts.length)) return direct;
  return Math.max(direct, searchTier(f, q, slots, true) - 0.5);
}

function cleanSearchTerms(terms) {
  return (Array.isArray(terms) ? terms : []).map((t) => String(t || "").toLowerCase().replace(/^#+/, "")).filter(Boolean);
}

export function searchRelevance(hobby, q, terms) {
  const norm = typeof q === "string" ? q.trim().toLowerCase() : "";
  return searchScoreSlots(hobby, norm, searchSlots(cleanSearchTerms(terms)));
}

// Letters changed, added, dropped or swapped between two words; stops past `max`.
function typoDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      let d = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      // A swap counts a shade less, so "paino" means "piano" rather than "paint".
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, prev2[j - 2] + 0.9);
      row.push(d);
    }
    if (Math.min(...row) > max) return max + 1;
    prev2 = prev;
    prev = row;
  }
  return prev[b.length];
}

// Every word the catalog knows, weighted so names and tags win a tie.
function searchVocabulary(hobbies) {
  const vocab = new Map();
  const add = (word, weight) => vocab.set(word, (vocab.get(word) || 0) + weight);
  for (const word of Object.keys(SEARCH_SYNONYMS)) add(word, 50);
  for (const h of hobbies) {
    const f = extractHobbySearchFields(h);
    for (const w of f.nameWords) add(w, 100);
    for (const w of f.tagWords) add(w, 20);
    for (const w of f.taglineWords) add(w, 2);
    for (const w of f.otherWords) add(w, 1);
  }
  return vocab;
}

// Everyday words the catalog may not use, which are not typos.
const PLAIN_WORDS = new Set((
  "hate hates hating dislike avoid stand sick rather never nothing away isnt cant cannot dont lonely loneliness sleep "
  + "asleep insomnia depressed depression feeling feel down anxious anxiety stress stressed tired girlfriend boyfriend "
  + "partner wife husband parents father mother brother sister daughter family grandad granny children child teen "
  + "teenager year years euro euros night evening winter summer weekend school work earn cash sell hurt harm myself "
  + "kill suicide suicidal dying death drive sure idea clue know "
  + "strong stronger shy adhd adrenaline better marathon concentrate focus date phone thrill meditation own "
  // Found by running common words through the fixer: each was being turned into another word.
  + "awake boring brave dare dead dear diary disabled eager elder elderly excited gave hers hope however imagine "
  + "keen kiss lady lame lawyer leap lovely loyal made mayor mention mere moral niece none onion ounce pail peach "
  + "pity police possess pray present presents probable propose quantity quarrel receipt refuse regard reply resign "
  + "retain retire retired revenge sake scorn seize servant shame sincere skirt slave spite steal stocking stoop "
  + "struck suffer suppose swallow tame tempt thorn threw thus tobacco took tremble valuable various victory wade "
  + "waiter weary wicked widow wink wise worship senior seniors pregnant unemployed campus vacation burnout "
  + "productive fiance colleague coworker windy stormy allergic drinking quitting breakup tourist hostel sporty "
  + "nerdy geeky outdoorsy trending christmas xmas holiday holidays birthday pensioner retirement apartment dorm "
  + "bedsit nearby couple wifi sleepover sleepovers grandma grandpa deaf blind dyslexic autistic wheelchair "
  + "pregnant youtube trending japanese arthritis hobby hobbies reflexes "
  + "naps nap napping toddlers grandson granddaughter scrolling doomscrolling skint "
  + PLACES.replaceAll("|", " ") + " "
).trim().split(" "));

// "likes" and "dragons" are a known word with an ending, not misspellings.
const ENDINGS = [["s", [""]], ["es", [""]], ["ies", ["y"]], ["ed", ["", "e"]], ["d", [""]], ["ing", ["", "e"]], ["ly", [""]], ["er", ["", "e"]], ["ers", ["", "e"]]];
function hasKnownStem(term, vocab) {
  return ENDINGS.some(([end, adds]) => term.endsWith(end) && term.length - end.length >= 3
    && adds.some((add) => vocab.has(term.slice(0, -end.length) + add)));
}

// A word seen only once or twice in descriptions ("nape") is not what someone meant to type.
const TYPO_TARGET_WEIGHT = 5;

// A word the catalog has never heard of becomes the closest one it has.
function fixTypo(term, vocab) {
  const bare = term.replace(/[^\p{L}]/gu, "");
  if (term.length < 4 || /\d/.test(term) || SENTENCE_FILLER.has(term) || PLAIN_WORDS.has(bare)
    || COMMON_WORDS.has(bare) || hasKnownStem(bare, vocab)
    || Object.hasOwn(SEARCH_WISHES, term) || [...PHRASE_WISHES, ...SENTENCE_WISHES].some(([re]) => re.test(term))) return term;
  for (const word of vocab.keys()) if (word.startsWith(term)) return term;
  const max = term.length < 7 ? 1 : 2;
  let best = term;
  let bestDistance = max + 1;
  let bestWeight = 0;
  for (const [word, weight] of vocab) {
    // People rarely get the first letter wrong, and a short word rarely has one too many.
    if (word[0] !== term[0] && !(word[0] === term[1] && word[1] === term[0])) continue;
    if (weight < TYPO_TARGET_WEIGHT) continue;
    if (term.length <= 4 && word.length < term.length) continue;
    const distance = typoDistance(term, word, max);
    if (distance < bestDistance || (distance === bestDistance && weight > bestWeight)) {
      best = word;
      bestDistance = distance;
      bestWeight = weight;
    }
  }
  return bestDistance <= max ? best : term;
}

const CRISIS_WORDS = /\b(suicid\w*|self[- ]?harm\w*|(kill|hurt)(ing)? myself|want to die|end my life)\b/i;
const LOW_WORDS = /\b(depress(ed|ion)|lonely|loneliness|feeling (low|down)|low mood|anxiety|anxious|panic attacks?)\b/i;
// The catalog does not record who a hobby suits, so it says so instead of guessing from a stray word.
const ACCESS_WORDS = /\b(wheel ?chair|hearing (loss|impaired)|visually impaired|partially sighted|disab(led|ility)|pregnan(t|cy)|one[- ]handed|dyslexi[ac]|autis(m|tic))\b|^\s*((i am|i'm|im|for( the| a)?) )?(deaf|blind)( people| person)?\s*$|\b(i am|i'm|im) (deaf|blind)\b/i;
const ACCESS_NOTE = "Otium does not record which hobbies suit a disability or health condition, so it cannot filter for that. Search for what you enjoy instead, such as music, animals or making things.";
const HELP_LINES = "Samaritans are free on 116 123, day or night. Under 18, ring Childline on 1800 66 66 66. In an emergency, ring 112 or 999.";

// Help lines for a search that sounds like someone is struggling. `only` means show nothing else.
export function searchSupport(query) {
  const text = String(query || "");
  if (CRISIS_WORDS.test(text)) return { only: true, text: `Please talk to someone now. ${HELP_LINES}` };
  if (LOW_WORDS.test(text)) return { only: false, text: `If it all feels heavy, you can talk to someone. ${HELP_LINES}` };
  if (ACCESS_WORDS.test(text)) return { only: true, text: ACCESS_NOTE };
  return null;
}

/**
 * Everything one search needs: a scorer for each hobby, and `corrected` when a
 * misspelt word was swapped for a known one. `core` is the words without filler
 * like "how to"; `wish` says the whole search describes a wish, not a name.
 */
export function prepareSearch(hobbies, query) {
  const asked = String(query || "").toLowerCase()
    .replace(/^\s*instruments?\s*$/, "play an instrument")
    .replace(new RegExp(`^\\s*(${PLACES})\\s*$`), "things to do in $1")
    .replace(/\b(my )?(phone|laptop|tablet)( screen)?( is| has)? (broke|broken|cracked)\b/g, "electronics repair")
    .replace(/\b(d\s*(&|and|n)\s*d|dungeons (&|and|n) dragons)\b/g, "dnd")
    .replace(/\bcook(ing)? for (one|myself)\b/g, "home cooking")
    .replace(/\b(tie|tying) (a |my )?tie\b/g, "personal style")
    .replace(/\b(leak(ing|y)|dripping) taps?\b|\bblocked (sink|drain|toilet)\b/g, "home tool basics")
    .replace(/\b(car|bike) (wont|won't|won’t|will not|doesnt|doesn't) (start|go|work)\b/g,
      (_, what) => (what === "car" ? "car maintenance" : "bicycle mechanics"))
    // Looking for work is the CVs and interviews skill, whatever kind of job it is.
    .replace(/\b(((a )?(part[- ]?time|summer|weekend|first) (job|work))|find(ing)? (a )?(job|work))\b/g, "job interviews")
    .replace(/\bcamping (trip|holiday)s?\b/g, "camping")
    .replace(/\b(fix|repair|mend)(ing)? (my |a )?(cracked |broken )?(phone|tablet|laptop|computer)( screen)?\b/g, "electronics repair")
    .replace(/\bwrit(e|ing) (a |my )?(book|novel|story|stories)\b/g, "fiction writing")
    .replace(/\b((start(ing)?|make|making|run(ning)?)( a| my)? youtube( channel| videos?)?|youtube channel|youtuber)\b/g, "making videos")
    .replace(/\b(learn|speak|practise|study)(ing)?( to speak)? (japanese|chinese|mandarin|korean|polish|portuguese|arabic)\b/g, "conversational language")
    .replace(/\b(gaeilge|irish language|(learn|speak|practise|study)(ing)?( to speak)? irish)\b(?! (dance|dancing|music))/g, "conversational language");
  const typed = cleanSearchTerms(asked.split(/\s+/));
  if (!typed.length) return { terms: [], core: [], wish: false, corrected: null, score: () => 0 };
  const vocab = searchVocabulary(hobbies);
  // "star gazing" and "bird watching" are also tried as one word.
  const oneWord = typed.length === 2 && (vocab.has(typed.join("")) || Object.hasOwn(SEARCH_SYNONYMS, typed.join("")))
    ? typed.join("")
    : "";
  const terms = oneWord ? typed : typed.map((t) => fixTypo(t, vocab));
  const corrected = terms.some((t, i) => t !== typed[i]) ? terms.join(" ") : null;
  const q = terms.join(" ");
  const slots = searchSlots(terms);
  // "sing" should not match "single" when real singing hobbies exist.
  for (const slot of slots) {
    if (slot.term.length <= 4) {
      slot.strict = hobbies.some((h) => {
        const f = extractHobbySearchFields(h);
        return hasForm(f.nameWords, slot.forms) || hasForm(f.tagWords, slot.forms);
      });
    }
  }
  const core = terms.filter((t) => !SEARCH_FILLER.has(t));
  const coreSlots = core.length && core.length < terms.length ? slots.filter((s) => !SEARCH_FILLER.has(s.term)) : null;
  const wishKey = Object.hasOwn(SEARCH_WISHES, q) ? q : core.join(" ");
  const wish = Object.hasOwn(SEARCH_WISHES, wishKey) ? SEARCH_WISHES[wishKey] : null;
  const joined = oneWord ? searchSlots([oneWord]) : null;
  const sentence = wish ? null : readSentence(q);
  if (sentence) return orClosest(hobbies, { terms, ...sentenceSearch(hobbies, q, slots, sentence), corrected });
  const score = (h) => {
    let best = searchScoreSlots(h, q, slots);
    if (joined) best = Math.max(best, searchScoreSlots(h, oneWord, joined) - 0.25);
    if (coreSlots) best = Math.max(best, searchScoreSlots(h, core.join(" "), coreSlots) - 0.25);
    if (wish?.(h)) best = Math.max(best, 5.25);
    return best;
  };
  return orClosest(hobbies, { terms, core: core.length ? core : terms, wish: Boolean(wish), corrected, score });
}

// When nothing has every word ("drawing dogs"), rank by how many of them each one
// names in its title, tags or tagline, and say so with `partial`.
function orClosest(items, result) {
  if (result.wish || result.core.length < 2 || items.some((h) => h.name && result.score(h) > 0)) return result;
  const parts = result.core.map((word) => ({ word, slots: searchSlots([word]) }));
  const score = (h) => parts.reduce((sum, p) => {
    const tier = searchScoreSlots(h, p.word, p.slots);
    return sum + (tier >= 1.5 ? tier : 0);
  }, 0) / parts.length;
  return items.some((h) => h.name && score(h) > 0) ? { ...result, score, partial: true } : result;
}

// A sentence: the hobby must fit every wish and match whatever words are left.
// A name that starts with the whole sentence ("dance fitness", "solo card games") still wins.
function sentenceSearch(hobbies, q, slots, { wishes, never, rest }) {
  const restSlots = searchSlots(rest);
  const restText = rest.join(" ");
  const fits = (h) => wishes.every((test) => test(h));
  const allowed = (h) => never.every((test) => test(h));
  const words = (h) => (rest.length ? searchScoreSlots(h, restText, restSlots) : 5.25);
  // If nothing is named or tagged with the leftover words and also fits ("cheap guitar"),
  // the words matter more than the wish.
  const useWishes = !rest.length || hobbies.some((h) => h.cost !== undefined && fits(h) && words(h) >= 3);
  const score = (h) => {
    const named = rest.length
      ? searchScoreSlots(h, q, slots)
      : extractHobbySearchFields(h).nameRaw.startsWith(q) ? 6 : 0;
    // Skills and topics with no hobby fields are matched on the leftover words alone.
    const wished = h.cost === undefined ? (rest.length ? words(h) : 0)
      : allowed(h) && (!useWishes || fits(h)) ? words(h) : 0;
    return Math.max(named >= 4.5 ? named : 0, wished);
  };
  return { core: rest.length ? rest : wordsOf(q), wish: !rest.length, score };
}

const wordsOf = (q) => q.split(" ").filter(Boolean);
