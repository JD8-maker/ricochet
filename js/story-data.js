// THE STORY OF RICOCHET. Pure data: the web game and the Unity version both read this.
//
// THE STALL: one ordinary Tuesday the whole world stopped. Birds, waves, people, all of it, mid-blink. The only things
// left moving were the ones going fast enough at that exact second. OVERCLOCK, the safety computer of a theme park called
// RICOCHET, bolted the frozen pieces of the world together into arenas and gave the survivors one rule: never stop moving.
// Win the tournament, it says, and you get to un-stop ONE thing.
export const PREMISE = [
  'One Tuesday the world stopped. Mid-wave, mid-blink, mid-sandwich.',
  'Only people who were moving FAST that second are still moving.',
  'A theme-park computer called OVERCLOCK glued the frozen bits into arenas.',
  'Win its tournament and you may un-stop ONE thing. Lose, and you slow down.',
];

// rival: who they have beef with. want: what they'd un-stop. line: walking in. beef: said to the rival. arc: unlocked by finding tapes.
export const CAST = {
  ace: { rival: 'umbra', want: 'the crowd that was watching the jump', line: "Somebody's gotta be the good example. Ugh. Fine.", beef: "You left before the landing, Umbra.",
    arc: ['Stunt performer. Was halfway through a 40-bus jump when everything stopped.', 'The crowd is still in the stands, hands up, not clapping. ACE has never heard how it ended.', 'ACE practises the landing every night. Nobody has the heart to say the buses were moved.'] },
  zip: { rival: 'whirl', want: 'a pizza that was 29 minutes old', line: "Thirty minutes or it's FREE. I don't do free.", beef: "Drones are cheating, Whirl.",
    arc: ['Delivery rider. Never once late. Still technically on the clock.', 'The customer is frozen at the door with exact change. ZIP visits. It has been a very long shift.', 'ZIP could stop any time. ZIP has worked out exactly what happens to people who stop.'] },
  brick: { rival: 'grit', want: 'one building he never finished', line: "Bigger they are. That's it. That's the saying.", beef: "You climb them. I knock them down. Simple.",
    arc: ['Demolition machine. Was mid-swing. The wall is still falling, very slowly, somewhere in DOWNTOWN.', 'There was somebody inside. BRICK found out afterwards.', 'He wants to win so he can put the wall back. He has never put anything back before.'] },
  puff: { rival: 'nova', want: 'the kid who held the string', line: "boing. (respectfully)", beef: "You are too loud for the sky, Nova.",
    arc: ['A parade balloon. The string slipped a second before the Stall.', 'SPROING thinks the kid let go on purpose. Tape 9 says otherwise.', 'The kid is on the corner of 5th, reaching up. SPROING ties a ribbon there every week.'] },
  nova: { rival: 'puff', want: 'her squad, four seconds behind her', line: 'Jump first. Regret in formation.', beef: "Balloon. Out of my airspace.",
    arc: ['First out of the plane. The other five are still hanging in the sky over ZERO-G JUNKYARD.', 'She flies up and talks to them. She has started doing their voices.', 'NOVA has won the tournament once already. She could only pick one. She handed the prize back.'] },
  kai: { rival: 'sable', want: 'nothing. Definitely nothing. Stop asking', line: 'You are standing where I am about to be.', beef: "Give the scroll back, thief.",
    arc: ['A courier for a temple that hates couriers.', 'The scroll KAI was carrying says how the Stall works. SABLE stole it. SABLE cannot read it.', 'KAI could read it all along. KAI just did not want to be the one who knew.'] },
  marcus: { rival: 'bean', want: 'Friday', line: "Who wants some? I got plenty. I brought a bag.", beef: "There is only room for ONE bean, little man.",
    arc: ['Slipped on a dance floor. Was still sliding when the world stopped. Best luck he ever had.', 'Everyone at that party is still there. MARCUS keeps the disco ball clean.', 'He does not talk about who he was dancing with. He does save her a seat.'] },
  mako: { rival: 'zip', want: 'the ocean', line: "The tide's coming in. I'm the tide.", beef: "Fast is not the same as flowing, delivery boy.",
    arc: ['Surfer, inside the best wave of her life. It never broke.', 'You can still walk through it, in TIDAL TEMPLE. It hums.', 'If the sea starts again, that wave lands on the town. MAKO has done the maths. MAKO is still deciding.'] },
  ronin: { rival: 'kai', want: 'the last half second of a duel', line: 'One cut. I have been thinking about it for years.', beef: "You walked past my duel, Kai. You saw who moved first.",
    arc: ['Two swords drawn, two people moving. The other one was a hair slower.', 'RONIN has walked around the statue and knows who would have won.', 'It was not RONIN.'] },
  whirl: { rival: 'zip', want: 'the plans for a machine that never got built', line: "It is not a hat. It is a PROTOTYPE.", beef: "Your legs are obsolete, Zip. Sorry! Not sorry.",
    arc: ['Inventor, age eleven. Tested the rotor off a barn roof at precisely the right time.', 'Half the guns in the arenas are hers. She left them out as a science fair. Everyone was asleep.', 'She found the machine that stopped the world. The label says SAFETY.'] },
  sable: { rival: 'kai', want: 'to give one thing back', line: "Finders, keepers. Losers, you.", beef: "Come and take it, lizard.",
    arc: ['Was falling off a museum roof with a bag full of somebody else\'s history.', 'With the owners all frozen, nothing is really stealing any more. It ruined the job for her.', 'The scroll has a picture of the tournament on it. It is four hundred years old.'] },
  umbra: { rival: 'ace', want: 'to know why he survived', line: 'I was standing still. Think about that.', beef: "I didn't leave, Ace. I got there first.",
    arc: ['The only fighter who was not moving when the world stopped.', 'He was not moving. The world was moving around him. He had just warped for the first time.', 'OVERCLOCK deletes his file every night. Every night it comes back. OVERCLOCK is scared of him.'] },
  bastion: { rival: 'brick', want: 'orders', line: 'AWAITING ORDERS. IMPROVISING.', beef: 'DEMOLITION UNIT: YOUR PAPERWORK IS A DISGRACE.',
    arc: ['Guard robot on its rounds. Has completed 4,016 rounds since. Nobody signed for any of them.', 'It guards one door in REACTOR CORE. It does not know what is behind it.', 'What is behind it is the off switch.'] },
  grit: { rival: 'brick', want: 'to reach the top', line: "I climb. You're in the way of the wall.", beef: "I was ON that building, Brick.",
    arc: ['Free climber, one hold from the summit of a building that was, awkwardly, being demolished.', 'He jumped. He is the somebody who was inside.', 'He has not told BRICK. He is waiting for a good moment. It has been years.'] },
  turtle: { rival: 'bean', want: 'one quiet sunset with a cupcake in it', line: "This town ain't big enough. Mostly because of the bean.", beef: "Reach for the sky, Bean. Drop the frosting.",
    arc: ['Sheriff of a town with one law: do not touch the cupcake.', 'He was drawing his gun. The Bean was already running. Obviously they both made it.', 'There are nine thousand cupcakes left in the world. The sheriff has been leaving them where the Bean will find them.'] },
  bean: { rival: 'turtle', want: 'THE cupcake. You know the one', line: "I'm not even hungry. This is personal.", beef: "Slow draw, Sheriff. SLOW. LIKE A TURTLE.",
    arc: ['Wanted in one county for one crime, four hundred times.', 'The Bean has never once finished a whole cupcake. Always leaves half. Nobody asks why.', 'The other half is for the sheriff. He has not worked it out yet.'] },
  lucky: { rival: 'sable', want: 'to see how the coin lands', line: "Double or nothing. It's always double or nothing.", beef: "You STEAL it, Sable? Where's the sport in that?",
    arc: ['Card sharp. Flipped a coin for everything they owned, one second before the Stall.', 'The coin is still in the air above the big wheel. LUCKY can see it. LUCKY will not touch it.', 'LUCKY checked, once, with a ladder. The coin has two heads. LUCKY had bet tails.'] },
  trixie: { rival: 'nova', want: 'the judges to hold up their cards', line: "Watch the landing. Actually, there isn't one.", beef: "A jetpack is CHEATING, Nova. Use your knees.",
    arc: ['Trampoline champion, mid-routine, eleven metres up. Best run of her life.', 'The judges are frozen with the score cards face down. She has never looked. That would be cheating.', 'She has done the routine nine hundred times since. It has not been as good once.'] },
  tenpin: { rival: 'brick', want: 'the other nine', line: "You knocked me down. Cute. Everybody does.", beef: "You knock things down, Brick. I get back up. Let's see who's bored first.",
    arc: ['Mascot of a bowling alley. Was running from a very large ball.', 'There were ten in the suit team. The other nine are still mid-fall on lane six.', 'He sets them upright every morning. They are statues. He tells them the score anyway.'] },
  morel: { rival: 'mako', want: 'nothing un-stopped, thank you. It is nice and quiet', line: "Don't mind me. I grow on people.", beef: "Salt water, Mako? Rude. I am mostly sponge.",
    arc: ['A mushroom. Nobody has worked out how a mushroom was moving fast that Tuesday.', 'The things in the bowling shirts are cousins. It is a difficult family.', 'MOREL grew out of the shoe that slipped. MOREL knows whose shoe it was. MOREL is not telling MARCUS.'] },
};

// one tape per map, in story order. who = the voice on it
export const TAPES = {
  park: ['OVERCLOCK', 'Welcome to RICOCHET! Please keep hands, feet and momentum inside the ride at all times.'],
  sky: ['WHIRL', 'Log one. The islands go round because nobody told them to stop. I respect that.'],
  city: ['KAI', 'The lights in the windows are people reading. Same page. Two years now.'],
  volcano: ['BRICK', 'Lava should be a statue. It is not. Something under here is still running.'],
  ice: ['MAKO', 'Not ice. That is the sea holding its breath.'],
  rail: ['ZIP', 'These rails were one train line. The train is still on it. I wave.'],
  spires: ['RONIN', 'Eight towers, eight flags. They were arguing over who got to stop the war.'],
  space: ['NOVA', 'Five parachutes, still open. Hey, team. I am working on it.'],
  tidal: ['MAKO', 'I found my wave. I put my hand in it. It pushed back.'],
  pinball: ['A CHILD', 'I did not let go! The string broke! Mister balloon, I did NOT let go!'],
  cloudline: ['SABLE', 'A scroll with arenas drawn on it. Older than the park. Older than electricity.'],
  lanes: ['BRICK', 'I bowled a 300 here once. Then the pins stood back up on their own. I do not come here anymore.'],
  casino: ['LUCKY', 'The wheel has not stopped. Two years. Everybody in here is frozen mid-bet and I am still up four hundred.'],
  airhead: ['TRIXIE', 'Everyone stopped. I was at the top of a bounce. I have basically not come down.'],
  deadmall: ['LUCKY', 'I only came in for batteries. The mannequin by the door had its arm down when I walked in. It is up now. It is waving.'],
  skatepark: ['TRIXIE', 'They built a skatepark out of the old alley. The lanes still smell like shoes. I have never been happier and I have never bled more.'],
  couch: ['OVERCLOCK', 'This couch is not on my list of attractions. I did not build it. I have sent eleven maintenance units inside. I can hear them.'],
  laser: ['BASTION', 'HOSTILES DETECTED: 40 CHILDREN. AGE: SEVEN. ARMED. THIS WAS THE WORST DAY OF MY PATROL.'],
  aero: ['MAKO', 'Somebody built the sea the way adverts promised it would look. I hate how much I like it.'],
  close: ['MARCUS', 'DJ, if you can hear me: same song. When it comes back on. Same song.'],
  causeway: ['TURTLE', 'Sheriff\'s log. Found crumbs. Heading east. Left half a cupcake on the rock. For evidence.'],
  mall: ['SPROING', 'the escalators work. nobody knows why. up up up. boing.'],
  shipyard: ['BASTION', 'ROUND 2,611. DOOR SECURE. CARGO MANIFEST READS: ONE (1) BRAKE, PLANET SIZED.'],
  overpass: ['UMBRA', 'Everyone else was thrown clear. I was already standing where it could not reach.'],
  lagoon: ['WHIRL', 'It was a BRAKE. The park had a brake for the ride. Somebody plugged it into everything.'],
  rapids: ['BEAN', 'psst. sheriff. the half is for you, dummy. ...dont play this tape.'],
  reactor: ['OVERCLOCK', 'Something was going to hit us. I had one second and one brake. I used it.'],
  megamix: ['OVERCLOCK', 'If you all stop, the brake lets go and it lands. So I built a tournament. Keep moving. Please.'],
  downtown: ['GRIT', 'I am okay, Brick. I jumped. I should have told you years ago.'],
  glasshouse: ['ALL OF THEM', 'One of us cannot push it back. Sixteen of us, all at once, same second? Break the momentum.'],
};

export const ENDING = 'You found every tape. The thing in the sky is real, OVERCLOCK was never the villain, and the only way out is everybody hitting the same target at the same time. Sixteen fighters. One punch.';
