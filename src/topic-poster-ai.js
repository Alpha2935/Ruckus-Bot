// src/topic-poster-ai.js
// Auto-post random discussion topics to a channel every 5 hours.
// Categories: Anime, Gaming, Hot Takes, Hypotheticals, Would You Rather, Pop Culture, Brainstorm
// Guarantees: no repeats until each pool is exhausted, weighted category rotation.

import { ChannelType } from 'discord.js';
import { GENERAL_CHANNEL_ID } from './config.js';
const POST_INTERVAL_MS = 5 * 60 * 60 * 1000; // 5 hours

// Category rotation block — every 14 posts, this distribution is guaranteed:
const FOURTEEN_BLOCK_CATEGORIES = [
  'anime', 'anime',
  'gaming', 'gaming',
  'hot_take', 'hot_take',
  'hypothetical', 'hypothetical',
  'would_you_rather', 'would_you_rather',
  'pop_culture', 'pop_culture',
  'brainstorm', 'brainstorm',
];

// ===========================
// ==== TOPIC POOLS ====
// ===========================

const ANIME_TOPICS = [
  // --- Classic debates ---
  'Goku vs. Saitama — who actually wins in a no-rules fight? Drop your reasoning 👇',
  'Sub vs. Dub: which one actually enhances the experience? Fight me.',
  'Best shounen of ALL time: Naruto, One Piece, Bleach, Dragon Ball, or Jujutsu Kaisen?',
  'Most overpowered anime character ever created — who you got?',
  'Ufotable vs. MAPPA vs. KyoAni — which studio is the GOAT and why?',

  // --- Thought-provoking ---
  'Is Attack on Titan the greatest anime of this generation? Make your case.',
  'What anime moment genuinely made you cry? No shame zone here.',
  'Drop an underrated anime that more people NEED to watch.',
  'Which anime world has the best world-building? (One Piece, HxH, Naruto, etc.)',
  'Prime Luffy vs. Prime Naruto — who takes it and why?',

  // --- Power systems & lore ---
  'Nen vs. Chakra vs. Devil Fruits vs. Cursed Energy — best power system?',
  'Slice of life vs. battle shounen — which genre hits different for you?',
  'Greatest anime mentor ever: Jiraiya, Gojo, All Might, or someone else?',
  'Which anime opening do you NEVER skip? Drop the name.',
  'Your favorite Studio Ghibli movie — and why it\'s a masterpiece.',

  // --- Hot takes ---
  'Demon Slayer: genuinely peak or carried by animation? Be honest.',
  'Most satisfying anime ending you\'ve ever seen ? (No spoilers!) ',
  'Which anime villain do you secretly root for?',
  'Name an anime you dropped but came back to and ended up loving.',
  'Is Light Yagami a hero or a villain? There is no in-between.',

  // --- JoJo corner ---
  'Best JoJo part: Battle Tendency, Diamond is Unbreakable, Golden Wind, or Steel Ball Run?',
  'Is Dio the greatest anime villain of all time? Defend your answer.',
  'Which Stand would you want in real life? Be creative.',
  'JoJo fans: which fight was the most creative in the entire series?',
  'Hamon era or Stand era — which do you prefer?',

  // --- Deep cuts ---
  'Could Eren Yeager\'s plan in AoT ever be morally justified ? ',
  'If Lelouch fought Light Yagami in a pure strategy battle, who wins?',
  'Would you accept a Death Note if you found one? Be honest.',
  'Are Quirks in MHA actually a curse disguised as a power?',
  'Does the "power of friendship" trope ruin shounen or make it better?',
  'If Pokémon existed in real life, would society evolve or collapse?',
  'Which anime fight scene made your jaw literally drop?',
  'If you could erase one anime from your memory to rewatch fresh — which one?',
  'Which anime soundtrack goes the absolute hardest?',
  'Does One Piece deserve the hype after 1000+ episodes? Yes or no.',
  'Is Neon Genesis Evangelion about depression or hope? Discuss.',
  'Which anime side character deserves their own entire series?',
  'Anime movies vs. series finales — which format delivers better endings?',
  'If Stands from JoJo existed in the real world, would humanity survive?',
  'Do villains like Pain or Madara actually have better philosophies than the heroes?',
  'What anime would you recommend to someone who has NEVER watched anime?',
  'Which anime has the best character development across seasons?',
  'Solo Leveling anime — did it live up to the manhwa hype?',
  'Chainsaw Man: overhyped or genuinely goated?',
  'Which anime character would survive the longest in a real-world apocalypse?',
  'Best anime of the last 3 years? Pick only ONE.',
  'If you could remove one anime trope forever, which would it be?',
  'Which anime character has the most drip? (Outfit game on point)',
  'Frieren: Beyond Journey\'s End — is it the best modern fantasy anime?',
  'If you were isekai\'d right now, which world would you want to land in?',
];

const GAMING_TOPICS = [
  // --- Platform wars ---
  'PC vs. Console — the eternal debate. Where do you stand?',
  'PlayStation vs. Xbox vs. Nintendo — pick one and defend it with your life.',
  'Is mobile gaming real gaming? Let\'s hear both sides.',
  'Best gaming generation ever: PS2/Xbox era, PS3/360 era, or current gen?',

  // --- GOATs ---
  'Best game of all time? You can only pick ONE. Go.',
  'Most overrated game that everyone loves but you just don\'t get ? ',
  'Most UNDERRATED game that no one talks about?',
  'Best open-world game ever made — what\'s your pick ? ',
  'Greatest video game soundtrack of all time?',

  // --- Hot takes ---
  'Are loot boxes and microtransactions just legalized gambling?',
  'Is single-player gaming dying or stronger than ever?',
  'Should games be $70+? Are they worth the price?',
  'Are modern games too easy compared to old-school titles?',
  'Does graphics matter more than gameplay? Be real.',

  // --- Multiplayer ---
  'Best multiplayer game to play with the squad right now?',
  'Fortnite is still relevant in 2026 — agree or disagree?',
  'Most toxic gaming community? (Keep it civil lol)',
  'Drop the best co-op game you\'ve ever played.',
  'Battle royale vs. arena shooters — which do you prefer?',

  // --- Story & RPGs ---
  'Best RPG of the last decade? (Witcher 3, Elden Ring, BG3, etc.)',
  'Which game has the best story you\'ve ever experienced ? ',
  'Elden Ring vs. Breath of the Wild — which open world is better designed?',
  'Hardest game you\'ve ever completed ? Was it worth the suffering ? ',
  'Which game ending left you speechless?',

  // --- Industry ---
  'Is the gaming industry heading in the right direction?',
  'Live-service games: brilliant business or a plague on gaming?',
  'Should esports be recognized as a real sport?',
  'Which dead game deserves a comeback?',
  'If you could get any game remastered with current tech, which one?',

  // --- Fun picks ---
  'You\'re stuck on a deserted island with ONE game forever.Which one ? ',
  'Best boss fight in gaming history?',
  'Which game character would you want as your real-life best friend?',
  'If you could live inside any game world, where would you go?',
  'Most satisfying mechanic in any game? (Parrying, building, etc.)',
  'Which game do you keep going back to no matter how old it is?',
  'Minecraft or Terraria — which is the better sandbox?',
  'Best indie game you\'ve ever played ? ',
  'GTA 6: overhyped or justified hype? What are your expectations?',
  'Which game has the best DLC/expansion ever released?',
  'Speedrunning: impressive skill or just exploiting bugs?',
  'What game made you rage-quit the hardest?',
  'If you could have any in-game ability in real life, what would it be?',
  'Which game developer has fallen off the hardest?',
  'Best horror game that genuinely scared you?',
];

const HOT_TAKE_TOPICS = [
  // --- Food ---
  'Pineapple on pizza is NOT a crime — it\'s elite.Change my mind.',
  'Breakfast food > every other meal. This is a hill I will die on.',
  'Ketchup on eggs is perfectly normal. Fight me.',
  'Fast food is better than most restaurant food. Am I wrong?',
  'Water is the best drink ever and it\'s not even close.',

  // --- Tech & Social ---
  'Social media has done more harm than good. Agree or disagree?',
  'Short-form content (TikTok/Reels) is literally rotting our brains.',
  'AI is going to replace 50% of jobs in the next 10 years.',
  'Smartphones peaked years ago — new ones are barely different.',
  'Online friends are just as valid as IRL friends.',

  // --- Life & Society ---
  'School doesn\'t prepare you for real life.Discuss.',
  'Tipping culture should be abolished and replaced with fair wages.',
  'Working from home is better than office life in every single way.',
  'College/University is becoming a scam in 2026.',
  'Subscription services are out of control — we\'re renting everything.',
  'Cancel culture is more destructive than the things it tries to cancel.',

  // --- Entertainment ---
  'Most music today sounds the same. Prove me wrong.',
  'Remakes and reboots are killing original storytelling.',
  'Streaming has ruined how we watch movies and shows.',
  'The "good old days" weren\'t actually that good — we just have nostalgia.',

  // --- Spicy ---
  'Being "busy" all the time is not a flex, it\'s a problem.',
  'Hustle culture is toxic and needs to die.',
  'Introverts are just as social as extroverts — they just choose when.',
  'Talent is overrated. Consistency beats talent every time.',
  'Everyone should learn to cook. There are no excuses.',
  'Cold showers are overrated and the "benefits" are placebo.',
  'Money CAN buy happiness. Whoever said otherwise was lying.',
  'Most people don\'t actually have unpopular opinions — they just want attention.',
  'Books are still better than any other form of media.',
  'Spoilers don\'t actually ruin the experience.The journey matters more.',
  'Being a morning person is overrated. Night owls are more creative.',
  'Dogs are better than cats and this isn\'t even debatable.',
  'Cats are better than dogs. Dogs are just needy.',
  'The best era of the internet was 2008-2014. It\'s been downhill since.',
  'Most "life advice" from influencers is just recycled common sense.',
  'Ads have gotten so bad that they\'re making people hate products.',
  'People who say "I don\'t watch TV" aren\'t superior — they\'re just boring.',
  'Everyone should delete at least one social media app right now.',
];

const HYPOTHETICAL_TOPICS = [
  // --- Sci-fi & philosophy ---
  'If time travel were real, should it be banned entirely?',
  'Would you upload your consciousness to a computer for eternal life?',
  'If aliens contacted Earth tomorrow, should we respond?',
  'If reality is a simulation, does anything we do actually matter?',
  'If you could know the exact date of your death, would you want to?',

  // --- Superpowers ---
  'If you could have ONE superpower, what would it be and why?',
  'If everyone in the world got random superpowers tomorrow — chaos or utopia?',
  'You wake up with telekinesis. What\'s the first thing you do? ',
  'If you could turn invisible at will, would you use it for good or chaos?',
  'If you could read minds, would you actually want to?',

  // --- Life choices ---
  'If you could reset your life from birth but keep your memories, would you?',
  'You get $10 million but you can never use the internet again. Deal?',
  'If you could master any skill instantly, what would you choose?',
  'If you could live in any era of human history, when would you pick?',
  'You can only eat one cuisine for the rest of your life. Which one?',

  // --- Deep ones ---
  'If humans achieved world peace, would life become boring without conflict?',
  'If immortality was discovered, should everyone have access to it?',
  'Are humans naturally good or naturally evil at their core?',
  'If we erased all history books, would humanity repeat the same mistakes?',
  'Does free will actually exist, or are we just products of our environment?',

  // --- Creative ---
  'You can bring ONE fictional character to life. Who do you pick?',
  'If animals could talk, would we still eat meat?',
  'You accidentally become president for a day. What\'s your one executive order ? ',
  'If you could eliminate one minor inconvenience from existence, what would it be?',
  'You get to design one new planet. What\'s on it ? ',
  'If you could pause time for 1 hour per day, how would you use it?',
  'You find a portal to a parallel universe. Do you step through?',
  'If you could talk to your 10-year-old self, what would you say?',
  'Every lie you\'ve ever told suddenly becomes public.How screwed are you ? ',
  'You can make one rule that the entire world has to follow. What is it?',
  'If money was removed from society, how would the world function?',
  'You can remove one invention from history. What do you choose?',
  'If Earth had to send one person to represent all of humanity, who should it be?',
  'You get to live in any fictional universe but you\'re just a regular citizen. Which do you choose?',
  'If you could add one hour to the day but everyone gets it, what would change?',
  'You can prevent ONE historical event from happening. Which one?',
  'If dreams had a shared multiplayer mode, would you use it?',
  'You can know the answer to one unanswered question in the universe. What do you ask?',
];

const WOULD_YOU_RATHER_TOPICS = [
  'Would you rather have unlimited money or unlimited time?',
  'Would you rather be able to fly or be invisible?',
  'Would you rather live 200 years in the past or 200 years in the future?',
  'Would you rather know every language or play every instrument?',
  'Would you rather have no internet or no AC/heating?',
  'Would you rather explore the deep ocean or outer space?',
  'Would you rather be the funniest person in the room or the smartest?',
  'Would you rather live in a world with no music or no movies?',
  'Would you rather fight 100 duck-sized horses or 1 horse-sized duck?',
  'Would you rather never age physically or never age mentally?',
  'Would you rather have the ability to see 10 minutes into the future or 10 years?',
  'Would you rather lose all your memories or never be able to make new ones?',
  'Would you rather live in the city forever or the countryside forever?',
  'Would you rather be famous for something embarrassing or unknown for something amazing?',
  'Would you rather have free Wi-Fi everywhere or free food everywhere?',
  'Would you rather live in a world with Pokémon or in a world with superheroes?',
  'Would you rather always be 10 minutes late or 20 minutes early?',
  'Would you rather give up gaming forever or give up watching shows/movies forever?',
  'Would you rather have super speed or super strength?',
  'Would you rather live without your phone for a year or without a bed for a year?',
  'Would you rather be able to talk to animals or speak every human language?',
  'Would you rather have the power to control fire or water?',
  'Would you rather never eat your favorite food again or only eat your favorite food?',
  'Would you rather have a rewind button or a pause button for your life?',
  'Would you rather be the hero or the villain in a movie about your life?',
  'Would you rather always know when someone is lying or always get away with lying?',
  'Would you rather have unlimited battery on all devices or unlimited storage?',
  'Would you rather live in a treehouse or a houseboat?',
  'Would you rather be able to teleport or stop time?',
  'Would you rather win the lottery or live twice as long?',
  'Would you rather have dinner with your future self or your past self?',
  'Would you rather be locked in a library or a gaming cafe for a week?',
  'Would you rather have the ability to undo one decision per year or peek at one future event per year?',
  'Would you rather permanently have no ads on anything or permanently have free shipping on everything?',
  'Would you rather live in a world where it\'s always day or always night?',
  'Would you rather never have homework/work deadlines again or never have to sleep?',
];

const POP_CULTURE_TOPICS = [
  // --- Movies & Shows ---
  'Best movie you\'ve seen in the last year ? Name it.',
  'Which movie sequel actually SURPASSED the original?',
  'Most overrated show that everyone hypes but you don\'t get ? ',
  'Drop your guilty pleasure TV show. No judgment zone.',
  'Best movie trilogy of all time? (Lord of the Rings, Dark Knight, etc.)',

  // --- Music ---
  'Which decade had the absolute best music?',
  'Your all-time favorite song — the one you could listen to forever.',
  'Who is the most talented musician alive right now?',
  'Album that changed your taste in music?',
  'Is today\'s music actually worse or are we just nostalgic ? ',

  // --- Internet culture ---
  'Best meme of all time? Link it or describe it.',
  'Which YouTuber/creator has the best content right now?',
  'RIP Vine — what was the best Vine ever?',
  'Most iconic internet moment in history?',
  'Which social media platform will die next?',

  // --- Pop culture takes ---
  'Marvel or DC? Pick your side.',
  'Best superhero movie ever made?',
  'Star Wars or Star Trek — which franchise is superior?',
  'Harry Potter or Lord of the Rings — which universe would you live in?',
  'What celebrity would you want as your best friend?',

  // --- Trends ---
  'What trend from the past should make a comeback?',
  'What current trend needs to die immediately?',
  'Best fashion era? (90s, 2000s, 2010s, 2020s)',
  'Is celebrity culture getting too toxic?',
  'Which brand has the most loyal fanbase?',
  'Best comfort movie you put on when you\'re feeling down?',
  'Which fictional character do you relate to the MOST?',
  'If you could attend any concert in history, which one?',
  'Best TV show to binge-watch on a rainy weekend?',
  'Which cancelled show deserved more seasons?',
  'Drop a song that INSTANTLY puts you in a good mood.',
  'If your life had a theme song, what would it be?',
  'Best video game movie/show adaptation so far?',
  'Which fictional villain was actually RIGHT?',
  'What childhood movie still holds up perfectly today?',
  'Which celebrity downfall shocked you the most?',
  'Best "comfort food" show — the one you rewatch constantly?',
  'If you could erase one movie from existence, which one?',
  'Best duo in TV history? (Think Sherlock & Watson, etc.)',
  'Which fictional world has the best food?',
];

const BRAINSTORM_TOPICS = [
  // --- Reality & Existence ---
  'What if everything you see is just your brain\'s interpretation — and reality looks nothing like what you perceive?',
  'If the universe is infinite, does that mean there\'s another version of you living a completely different life right now?',
  'Are we living in a simulation? What evidence would convince you either way?',
  'What if déjà vu is actually a glitch in the simulation we\'re living in?',
  'If a perfect copy of you was created with all your memories — which one is the "real" you?',
  'Does the past actually exist, or is it just memories stored in the present moment?',
  'What if time isn\'t linear and everything is happening simultaneously?',
  'If you could prove we\'re in a simulation, would you tell the world or keep it secret?',

  // --- Consciousness & Identity ---
  'What makes you "you"? Your body? Your memories? Your thoughts? If all three changed, are you still the same person?',
  'If your brain was transplanted into another body, who would you be?',
  'Do animals have consciousness the same way we do, and we just can\'t understand it?',
  'At what point does AI become "alive"? Is there a line, or is it gradual?',
  'If you lost all your memories tomorrow, would you still be YOU?',
  'Is your "inner voice" actually you thinking, or something else entirely?',
  'Could plants be conscious in a way we haven\'t figured out yet?',

  // --- Society & Morality ---
  'Is morality real, or is it just something humans invented to keep society from collapsing?',
  'If lying could save 1000 lives, is it morally wrong? Where do you draw the line?',
  'Are laws and rules meant to protect people, or to control them?',
  'If poverty could be eliminated but it required everyone to give up 30% of their income, would people actually do it?',
  'Would the world be better or worse without religion? Discuss respectfully.',
  'Is true equality even possible, or will there always be a hierarchy?',
  'If crime dropped to zero, would we invent new things to be outraged about?',
  'Are humans inherently selfish, and everything we call "good" is just disguised self-interest?',

  // --- Human Nature ---
  'Why do humans fear death if it\'s the one thing guaranteed in life?',
  'Is jealousy a flaw or an evolutionary survival tool?',
  'Do people actually change, or do they just learn to hide who they really are?',
  'Is revenge ever justified, or does it just create an endless cycle?',
  'Why do humans create art? Is it a need, a desire, or something deeper?',
  'Are we addicted to suffering? Humans always find problems even when life is good.',
  'Is nostalgia a beautiful thing or a trap that stops you from enjoying the present?',

  // --- Future & Civilization ---
  'If humanity colonized Mars, should it have the same laws as Earth or start fresh?',
  'Will AI eventually develop emotions, or will it only ever simulate them?',
  'If we discovered alien life tomorrow, would it unite humanity or divide us further?',
  'Is social media the greatest invention or the beginning of humanity\'s downfall?',
  'In 500 years, what will future humans think was the dumbest thing about our era?',
  'If we could genetically engineer "perfect" humans, should we? What could go wrong?',
  'Would a world government bring peace or just create a bigger dictatorship?',
  'If you could redesign human society from scratch, what\'s the FIRST thing you\'d change?',
  'Is privacy already dead, and we\'re just pretending it still exists?',
  'If machines did ALL the work, what would humans do with their lives?',

  // --- Mind-benders ---
  'If you replaced every part of a ship one piece at a time — is it still the same ship? (Ship of Theseus)',
  'Can something be truly random, or does everything have a hidden cause?',
  'If a tree falls in a forest and no one hears it — does it make a sound? Actually think about it.',
  'Is math discovered or invented? Do numbers exist without humans?',
  'If you could know the answer to ONE question about the universe, what would you ask?',
  'Does infinity actually exist, or is it just a concept humans can\'t fully grasp?',
  'What if every choice you make creates a parallel universe where you chose differently?',
];

// ==== INTERNAL STATE ====
let started = false;
let intervalId = null;

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function makeCategoryQueue() {
  return shuffle(FOURTEEN_BLOCK_CATEGORIES);
}

function makePool(list) {
  return {
    master: list.slice(),
    bag: shuffle(list),
    next() {
      if (this.bag.length === 0) {
        this.bag = shuffle(this.master);
      }
      return this.bag.pop();
    }
  };
}

// Build pools for each category
const pools = {
  anime: makePool(ANIME_TOPICS),
  gaming: makePool(GAMING_TOPICS),
  hot_take: makePool(HOT_TAKE_TOPICS),
  hypothetical: makePool(HYPOTHETICAL_TOPICS),
  would_you_rather: makePool(WOULD_YOU_RATHER_TOPICS),
  pop_culture: makePool(POP_CULTURE_TOPICS),
  brainstorm: makePool(BRAINSTORM_TOPICS),
};

let categoryQueue = makeCategoryQueue();

function getNextCategory() {
  if (categoryQueue.length === 0) categoryQueue = makeCategoryQueue();
  return categoryQueue.pop();
}

// Category display config
const CATEGORY_META = {
  anime: { emoji: '🎎', label: 'Anime Talk' },
  gaming: { emoji: '🎮', label: 'Gaming Talk' },
  hot_take: { emoji: '🔥', label: 'Hot Take' },
  hypothetical: { emoji: '🤔', label: 'What If...' },
  would_you_rather: { emoji: '⚖️', label: 'Would You Rather' },
  pop_culture: { emoji: '🍿', label: 'Pop Culture' },
  brainstorm: { emoji: '🧠', label: 'Brainstorm' },
};

function getNextTopic() {
  const cat = getNextCategory();
  const topic = pools[cat].next();
  return { topic, cat };
}

async function postTopic(channel) {
  const { topic, cat } = getNextTopic();
  const meta = CATEGORY_META[cat];

  const content = [
    `${meta.emoji} **${meta.label}** ${meta.emoji}`,
    '',
    `> **${topic}**`,
    '',
    `💬 Drop your thoughts below! Let's get a discussion going 👇`,
  ].join('\n');

  await channel.send({ content, allowedMentions: { parse: [] } });
}

// ==== PUBLIC: start loop ====
export function startTopicLoop(client) {
  if (started) return;
  started = true;

  const doStart = async () => {
    try {
      const channel = await client.channels.fetch(GENERAL_CHANNEL_ID).catch(() => null);
      if (!channel || !channel.isTextBased?.() || channel.type === ChannelType.GuildVoice) {
        console.warn(`[topic-poster] Channel ${GENERAL_CHANNEL_ID} not found or not text-based.`);
        return;
      }

      // Post one shortly after startup
      setTimeout(() => {
        postTopic(channel).catch(err => console.error('[topic-poster] first post error:', err));
      }, 10_000);

      // Then every 5 hours
      intervalId = setInterval(() => {
        postTopic(channel).catch(err => console.error('[topic-poster] interval post error:', err));
      }, POST_INTERVAL_MS);

      console.log('[topic-poster] ✅ Started: posting every 5 hours across 6 categories.');
    } catch (e) {
      console.error('[topic-poster] Failed to start:', e);
    }
  };

  if (client.isReady?.()) doStart();
  else client.once('ready', doStart);
}

// Optional: stop if you ever need it
export function stopTopicLoop() {
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
    started = false;
    console.log('[topic-poster] Stopped.');
  }
}
