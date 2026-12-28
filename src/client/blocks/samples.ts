/** Words for reviewing the blocks. "Longest" fills every line to its limit. */
const priced = (...items: [string, string, string][]) => Object.fromEntries(items.flatMap(([title, price, body], i) => [[`item${i + 1}Title`, title], [`item${i + 1}Price`, price], [`item${i + 1}Body`, body]]));

export const SAMPLES: Record<string, Record<'header' | 'story' | 'prices', Record<string, string>>> = {
  'Pottery studio': {
    header: { name: 'Wobble Wheel', title: 'Get muddy', body: 'Weekend wheel-throwing for people who have never touched clay.', action: 'Book a weekend' },
    story: { title: 'A small room, a few wheels', body: 'We keep classes small so there is time to sit beside you when your walls wobble. And they will. Most first pots lean, slump or turn into something shallower than planned. We would rather you leave with one bowl you understand than a shelf of rushed ones.' },
    prices: { title: 'Pick a weekend', ...priced(['Taster', '$65', 'Two hours at the wheel. Keep one piece, fired and glazed.'], ['Full weekend', '$160', 'Saturday throwing, Sunday trimming. Keep up to three.'], ['Pair', '$120', 'Two people, two wheels, one very messy table.']) },
  },
  'Dog walker': {
    header: { name: 'Two Sisters Walks', title: 'Long walks, happy dogs', body: 'Two sisters, two leashes and the shadiest routes in Austin.', action: 'Meet us first' },
    story: { title: 'Why we started', body: 'We grew up with dogs who rode in the back of a pickup and slept on the porch. When we moved into the city, we kept meeting dogs who waited all day for ten minutes outside. So we started walking them properly.' },
    prices: { title: 'Simple prices', ...priced(['Quick loop', '$18', 'Twenty minutes around the block, water after.'], ['Long walk', '$32', 'A full hour, mostly shade, always a photo.'], ['Puppy visit', '$22', 'A short walk, lunch and a lot of patience.']) },
  },
  'Tool-sharing app': {
    header: { name: 'Ladderly', title: 'Your neighbor already owns a ladder', body: 'Borrow tools from people in your building, and lend the ones you never use.', action: 'Find your building' },
    story: { title: 'One drill, forty apartments', body: 'Most drills run for a few minutes in their whole life. In a building of forty homes, that is a lot of drills in a lot of closets. Ladderly keeps one list for the building, so you can see who has what and ask for it tonight.' },
    prices: { title: 'Plans', ...priced(['One building', 'Free', 'Every tool, every neighbor, no limit.'], ['Several buildings', '$9', 'A month, for managers with more than one address.']) },
  },
  Longest: {
    header: { name: 'Northumberland Clockmakers', title: 'Extraordinary restoration for grandfather clocks and barometers', body: 'Mechanical restoration, dial repainting and long-case cabinetry, with collection and delivery throughout the surrounding counties and islands, all year.', action: 'Arrange a consultation' },
    story: { title: 'Three generations of patience, springs and remarkable stubbornness', body: 'Every movement is dismantled, photographed and cleaned by hand before anything is replaced. Where a wheel is worn we recut it, and where a pinion is cracked we turn a new one on the same lathe our grandmother used. Nothing leaves until it has kept time for thirty consecutive days on the workshop wall, watched by whoever is making the tea.' },
    prices: { title: 'What a straightforward restoration usually costs you', ...priced(['Comprehensive mechanical overhaul', '$1,450', 'Dismantling, cleaning, rebushing and thirty days of testing on the wall.'], ['Dial repainting and gilding', '$1,275.50', 'Numerals, moon phases and spandrels, matched to surviving original paint.'], ['Cabinet and veneer restoration', 'From $980', 'Structural repairs, veneer patches and traditional French polishing.'], ['Annual maintenance visit', '$165', 'Oil, adjustment and a written report, at your home, once every year.']) },
  },
};
