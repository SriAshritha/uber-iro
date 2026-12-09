/**
 * HARD-CODED problem catalogue + sample descriptions (India, prices in INR).
 * The first version of LeakLens does not read photos yet: the customer describes the problem (or taps one of the
 * sample descriptions) and the text is matched against this catalogue (see services/diagnosis.service.js).
 * Edit freely: change prices, add issues, add keywords. "word*3" gives a keyword weight 3 (default 1 for a single
 * word, 3 for a phrase).
 */

const PRICING = {
  visitCharge: 149,          // inspection / call-out
  hourlyRate: 300,           // labour per hour
  urgentSurchargePct: 20,    // emergency / "urgent" jobs
};

const ISSUES = [
  {
    key: 'leaking_tap', title: 'Leaking / dripping tap', icon: 'ri-drop-line', category: 'Taps & fixtures', severity: 'low',
    keywords: [ 'tap*3', 'faucet*3', 'dripping*2', 'drip*2', 'washer*2', 'nal*2', 'tap leaking*3', 'bib cock*3', 'handle leaking*2' ],
    cause: 'Worn-out washer, O-ring or cartridge inside the tap.',
    explanation: 'A tap that drips when closed usually has a hardened washer or a damaged cartridge. A slow drip can waste 10-15 litres a day.',
    fixSteps: [ 'Shut the supply to the tap', 'Open the tap and remove the worn washer / cartridge', 'Fit a new washer or cartridge and re-seal', 'Test for leaks under full pressure' ],
    parts: [ { name: 'Washer / cartridge / O-ring set', min: 30, max: 250 } ], labourHours: [ 0.5, 1 ], warranty: '7 days on workmanship',
  },
  {
    key: 'burst_pipe', title: 'Burst pipe / heavy water flow', icon: 'ri-alarm-warning-line', category: 'Pipes', severity: 'emergency',
    keywords: [ 'burst*4', 'gushing*4', 'spraying*3', 'flooding*3', 'flooded*3', 'pipe broke*4', 'broken pipe*4', 'water everywhere*3', 'heavy leak*3', 'pipe burst*4' ],
    cause: 'A pipe section has split or a fitting has failed under pressure (often old or corroded pipe, or frost/over-pressure).',
    explanation: 'Water is escaping at high volume. Close the main valve or the tank outlet now to limit damage, then the damaged section must be cut out and replaced.',
    fixSteps: [ 'Isolate water supply at the nearest valve', 'Cut out the damaged section', 'Fit new pipe and fittings (solvent-weld / threaded)', 'Pressure-test the repair', 'Check nearby joints for weakness' ],
    parts: [ { name: 'Pipe section, couplers and fittings', min: 300, max: 1200 } ], labourHours: [ 1.5, 3 ], warranty: '30 days on workmanship',
  },
  {
    key: 'pipe_joint_leak', title: 'Leaking pipe joint / connection', icon: 'ri-links-line', category: 'Pipes', severity: 'medium',
    keywords: [ 'joint*3', 'connection*2', 'under the sink*3', 'under sink*3', 'coupling*2', 'elbow*2', 'union*2', 'wet patch*2', 'behind the washing machine*2', 'leak*1', 'leaking*1', 'oozing*1' ],
    cause: 'Loose or worn joint, failed thread seal tape or a degraded rubber gasket.',
    explanation: 'Joints loosen over time with vibration and temperature changes. Re-sealing or replacing the coupling normally stops the leak.',
    fixSteps: [ 'Dry the area and locate the exact leak point', 'Disassemble the joint and clean threads', 'Re-seal with new thread tape / gasket or replace the coupling', 'Test under pressure' ],
    parts: [ { name: 'Sealant, tape, gasket or coupling', min: 50, max: 400 } ], labourHours: [ 1, 2 ], warranty: '14 days on workmanship',
  },
  {
    key: 'pipe_crack', title: 'Cracked pipe', icon: 'ri-split-cells-horizontal', category: 'Pipes', severity: 'high',
    keywords: [ 'cracked pipe*4', 'crack in pipe*4', 'pipe has a crack*4', 'pvc*3', 'cpvc*3', 'gi pipe*2', 'pipe crack*4', 'crack*1', 'cracked*1' ],
    cause: 'Age, impact or pressure has split the pipe wall; a crack will keep growing.',
    explanation: 'Small cracks can sometimes be bridged with epoxy, but a split pipe should normally be cut out and replaced with a new section.',
    fixSteps: [ 'Isolate supply and drain the line', 'Mark and cut out the cracked section', 'Fit new pipe with couplers', 'Pressure-test and check surrounding pipe' ],
    parts: [ { name: 'Replacement pipe and couplers', min: 150, max: 900 } ], labourHours: [ 1, 2.5 ], warranty: '30 days on workmanship',
  },
  {
    key: 'wall_crack_seepage', title: 'Wall / tile crack with water seepage', icon: 'ri-building-line', category: 'Cracks & seepage', severity: 'high',
    keywords: [ 'hairline crack*4', 'crack in the wall*4', 'cracks in the wall*4', 'cracks in wall*4', 'wall crack*4', 'wall*1', 'tiles*2', 'tile*2', 'seeping*3', 'seepage*3', 'damp*2', 'dampness*2', 'crack*1', 'cracks*1' ],
    cause: 'A crack in the wall or tile joint is letting water through, or a concealed pipe behind the wall is leaking into it.',
    explanation: 'Plumber will trace whether the water comes from a pipe behind the wall or from failed waterproofing, then seal the crack with waterproof epoxy / grout.',
    fixSteps: [ 'Trace the source of moisture (pipe test)', 'Open and clean the crack / tile joint', 'Apply waterproof epoxy or polymer sealant', 'Re-grout tiles and test with water' ],
    parts: [ { name: 'Waterproof epoxy / sealant / grout', min: 400, max: 1500 } ], labourHours: [ 2, 4 ], warranty: '30 days on workmanship',
  },
  {
    key: 'ceiling_leak', title: 'Ceiling leak / water stain', icon: 'ri-home-4-line', category: 'Cracks & seepage', severity: 'high',
    keywords: [ 'ceiling*4', 'upstairs*2', 'above*1', 'stain*2', 'peeling*2', 'paint peeling*3', 'brown stain*3', 'from the ceiling*4', 'slab*2' ],
    cause: 'A pipe or bathroom waterproofing in the floor above is leaking through the slab.',
    explanation: 'Water travels along the slab, so the visible stain is often away from the real source. The plumber will test the upstairs lines and bathroom.',
    fixSteps: [ 'Pressure-test pipes serving the area above', 'Locate and repair the leaking pipe or joint', 'Treat bathroom floor waterproofing if needed', 'Dry-out check after 24 hours' ],
    parts: [ { name: 'Pipe repair parts and waterproofing material', min: 500, max: 3000 } ], labourHours: [ 2, 5 ], warranty: '30 days on workmanship',
  },
  {
    key: 'hidden_leak', title: 'Suspected hidden leak', icon: 'ri-search-eye-line', category: 'Leak detection', severity: 'medium',
    keywords: [ 'hidden leak*4', 'water bill*3', 'meter running*4', 'meter*2', 'somewhere*2', 'cannot find*2', 'cant find*2', 'high bill*3', 'bill is high*3', 'concealed*3', 'underground*2' ],
    cause: 'A concealed pipe (in the wall, floor or underground) is leaking slowly.',
    explanation: 'A rising water bill or a meter that moves with all taps closed points to a hidden leak. It is found with a pressure test and a listening device.',
    fixSteps: [ 'Close all taps and check the meter', 'Pressure-test each branch to isolate the leak', 'Pin-point with a listening device', 'Repair or re-route the leaking section' ],
    parts: [ { name: 'Leak-detection consumables and repair parts', min: 300, max: 800 } ], labourHours: [ 1, 2 ], warranty: '14 days on workmanship',
  },
  {
    key: 'blocked_drain', title: 'Blocked drain / sink', icon: 'ri-filter-off-line', category: 'Drains', severity: 'medium',
    keywords: [ 'blocked*3', 'clogged*3', 'choked*3', 'not draining*4', 'drain*3', 'drainage*3', 'sink*2', 'slow drain*3', 'standing water*3', 'water stands*3', 'overflowing sink*3', 'jammed*2', 'stagnant*2' ],
    cause: 'Grease, food waste, hair or soap scum has built up in the trap or drain line.',
    explanation: 'The plumber will clear the blockage with a drain snake / jetting and clean the trap so water flows freely again.',
    fixSteps: [ 'Open and clean the trap', 'Clear the line with a drain snake or jetting', 'Flush with hot water', 'Test flow' ],
    parts: [ { name: 'Drain-cleaning consumables', min: 0, max: 200 } ], labourHours: [ 1, 2 ], warranty: '7 days on workmanship',
  },
  {
    key: 'blocked_toilet', title: 'Blocked toilet / commode', icon: 'ri-door-line', category: 'Drains', severity: 'medium',
    keywords: [ 'toilet*3', 'commode*3', 'wc*3', 'flush not working*3', 'toilet clogged*4', 'toilet blocked*4', 'water is rising*2', 'pan*1' ],
    cause: 'The toilet trap or the outlet line is blocked.',
    explanation: 'The plumber clears the trap with a closet auger and checks that the soil pipe is running freely.',
    fixSteps: [ 'Clear the trap with a closet auger', 'Check the outlet and vent', 'Flush-test several times' ],
    parts: [ { name: 'Consumables', min: 0, max: 300 } ], labourHours: [ 1, 2 ], warranty: '7 days on workmanship',
  },
  {
    key: 'running_toilet', title: 'Flush tank running / leaking', icon: 'ri-timer-flash-line', category: 'Taps & fixtures', severity: 'low',
    keywords: [ 'cistern*4', 'flush tank*4', 'keeps running*4', 'never stops*3', 'flush valve*4', 'toilet tank*3', 'tank keeps filling*3', 'flush*2' ],
    cause: 'Faulty flush valve, flapper or float in the cistern.',
    explanation: 'Water continuously trickles into the bowl. Replacing the flush valve or float mechanism fixes it.',
    fixSteps: [ 'Open the cistern and inspect the valve and float', 'Replace the faulty flush valve / float', 'Adjust the water level and test' ],
    parts: [ { name: 'Flush valve / float assembly', min: 150, max: 700 } ], labourHours: [ 0.5, 1.5 ], warranty: '14 days on workmanship',
  },
  {
    key: 'low_pressure', title: 'Low water pressure', icon: 'ri-speed-mini-line', category: 'Supply', severity: 'low',
    keywords: [ 'low pressure*4', 'low water pressure*4', 'weak flow*3', 'weak water*3', 'pressure*2', 'trickle*3', 'trickling*3', 'less water*2', 'shower weak*3' ],
    cause: 'Scale-clogged aerators / shower heads, a partly closed valve or a restricted supply pipe.',
    explanation: 'The plumber will check valves, descale outlets and look for restrictions in the pipe.',
    fixSteps: [ 'Check main and branch valves', 'Descale or replace aerator / shower head', 'Inspect supply line for restriction', 'Measure flow after the fix' ],
    parts: [ { name: 'Aerator / valve / flexible hose', min: 100, max: 800 } ], labourHours: [ 1, 2 ], warranty: '7 days on workmanship',
  },
  {
    key: 'geyser_leak', title: 'Geyser / water heater leak', icon: 'ri-fire-line', category: 'Water heater', severity: 'high',
    keywords: [ 'geyser*4', 'water heater*4', 'heater*3', 'hot water*2', 'inlet*2', 'outlet pipe*2' ],
    cause: 'Leaking inlet/outlet pipe, a worn pressure-relief valve or a failed connection at the geyser.',
    explanation: 'Switch the geyser off at the mains before the visit. The plumber repairs the plumbing connections; internal heater faults need an electrician.',
    fixSteps: [ 'Switch off power and close the inlet valve', 'Replace the leaking hose / valve / connection', 'Refill and test under heat' ],
    parts: [ { name: 'Geyser hose, valve or connector', min: 200, max: 1500 } ], labourHours: [ 1, 2 ], warranty: '14 days on workmanship',
  },
  {
    key: 'tank_overflow', title: 'Overhead tank overflow', icon: 'ri-water-flash-line', category: 'Supply', severity: 'medium',
    keywords: [ 'overhead tank*4', 'tank overflow*4', 'overflowing*3', 'float valve*4', 'ball cock*4', 'ballcock*4', 'sintex*3', 'water tank*2', 'tank*2' ],
    cause: 'The float valve (ball cock) is stuck or worn so the tank keeps filling.',
    explanation: 'Replacing the float valve stops the overflow and the wasted water.',
    fixSteps: [ 'Close the supply to the tank', 'Replace the float valve', 'Set the water level and test shut-off' ],
    parts: [ { name: 'Float valve (ball cock)', min: 150, max: 600 } ], labourHours: [ 0.5, 1.5 ], warranty: '14 days on workmanship',
  },
  {
    key: 'shower_mixer', title: 'Shower / mixer fault', icon: 'ri-showers-line', category: 'Taps & fixtures', severity: 'low',
    keywords: [ 'shower*3', 'mixer*4', 'diverter*3', 'hot cold*3', 'knob stuck*3', 'wall mixer*4' ],
    cause: 'Worn cartridge or diverter inside the mixer.',
    explanation: 'The mixer cartridge or diverter is replaced; if the unit is old, a new mixer may be recommended.',
    fixSteps: [ 'Close supply and remove the mixer cover', 'Replace the cartridge / diverter', 'Re-assemble and test hot / cold' ],
    parts: [ { name: 'Cartridge / diverter / mixer', min: 300, max: 2500 } ], labourHours: [ 1, 2 ], warranty: '14 days on workmanship',
  },
  {
    key: 'sewage_smell', title: 'Bad smell from drain', icon: 'ri-cloud-windy-line', category: 'Drains', severity: 'medium',
    keywords: [ 'smell*4', 'odour*4', 'odor*4', 'stink*4', 'foul*3', 'floor trap*3', 'gurgling*3', 'sewage*3' ],
    cause: 'Dry or damaged water-seal in the floor trap, or a blocked / missing vent pipe.',
    explanation: 'The plumber checks the trap seal, cleans or replaces the trap and checks the vent.',
    fixSteps: [ 'Inspect floor traps and sink traps', 'Clean or replace the trap', 'Check the vent line', 'Test for odour' ],
    parts: [ { name: 'Trap / cockroach trap / sealant', min: 100, max: 800 } ], labourHours: [ 1, 2.5 ], warranty: '14 days on workmanship',
  },
  {
    key: 'no_water_supply', title: 'No water supply', icon: 'ri-prohibited-line', category: 'Supply', severity: 'medium',
    keywords: [ 'no water*4', 'water not coming*4', 'not coming*3', 'motor*3', 'pump*3', 'no supply*3', 'dry tap*3', 'airlock*3', 'air lock*3' ],
    cause: 'Airlock or blocked line, closed valve, failed non-return (foot) valve, or a pump / motor plumbing fault.',
    explanation: 'The plumber checks valves and the suction line. Electrical faults in the motor itself need an electrician.',
    fixSteps: [ 'Check tank level and valves', 'Clear airlock / blockage in the line', 'Replace foot or non-return valve if faulty', 'Prime and test the pump line' ],
    parts: [ { name: 'Valve / fittings', min: 100, max: 1500 } ], labourHours: [ 1, 3 ], warranty: '14 days on workmanship',
  },
  {
    key: 'new_installation', title: 'Fixture installation / replacement', icon: 'ri-tools-line', category: 'Installation', severity: 'low',
    keywords: [ 'install*4', 'installation*4', 'fit*3', 'fitting*3', 'replace*3', 'new basin*4', 'wash basin*3', 'basin*2', 'new tap*3', 'new commode*4', 'purifier*3', 'ro*2', 'new*1' ],
    cause: 'Not a fault: a new fixture needs to be installed or an old one replaced.',
    explanation: 'The fixture itself is not included in the estimate; the price covers fittings and labour.',
    fixSteps: [ 'Isolate supply and remove the old fixture (if any)', 'Install and level the new fixture', 'Connect supply and waste lines', 'Test for leaks' ],
    parts: [ { name: 'Fittings, hoses, sealant (fixture not included)', min: 0, max: 500 } ], labourHours: [ 1, 3 ], warranty: '14 days on workmanship',
  },
];

// used when nothing matches
const FALLBACK = {
  key: 'general_inspection', title: 'General plumbing inspection', icon: 'ri-stethoscope-line', category: 'Inspection', severity: 'low',
  keywords: [],
  cause: 'We could not match your description to a known problem. A plumber needs to inspect it on site.',
  explanation: 'The base price covers the inspection visit and a basic repair. Additional parts are quoted on site.',
  fixSteps: [ 'Inspect the problem on site', 'Explain the cause and the repair options', 'Carry out the basic repair' ],
  parts: [ { name: 'Minor parts', min: 0, max: 300 } ], labourHours: [ 0.5, 1 ], warranty: '7 days on workmanship',
};

/** Sample descriptions for testing / quick-start chips. `expect` is the issue they must resolve to (checked by tests). */
const SAMPLES = [
  { text: 'My kitchen tap is dripping all night and wasting water', expect: 'leaking_tap' },
  { text: 'Bathroom tap keeps leaking from the handle', expect: 'leaking_tap' },
  { text: 'A pipe burst in my bathroom and water is gushing out everywhere', expect: 'burst_pipe' },
  { text: 'Water is spraying from a broken pipe and flooding the floor, urgent', expect: 'burst_pipe' },
  { text: 'Water leaking from the joint under the kitchen sink', expect: 'pipe_joint_leak' },
  { text: 'There is a wet patch near the pipe connection behind the washing machine', expect: 'pipe_joint_leak' },
  { text: 'The PVC pipe has a crack and water is oozing out', expect: 'pipe_crack' },
  { text: 'I found a hairline crack on the bathroom wall and the tiles feel damp', expect: 'wall_crack_seepage' },
  { text: 'Water is seeping through cracks in the wall', expect: 'wall_crack_seepage' },
  { text: 'Water is dripping from the ceiling of my bedroom, the bathroom is upstairs', expect: 'ceiling_leak' },
  { text: 'Brown stain on the ceiling and the paint is peeling', expect: 'ceiling_leak' },
  { text: 'My water bill is very high and I think there is a hidden leak', expect: 'hidden_leak' },
  { text: 'Kitchen sink is blocked and water is not draining', expect: 'blocked_drain' },
  { text: 'The bathroom drain is clogged and water is standing', expect: 'blocked_drain' },
  { text: 'Toilet is clogged and the water is rising in the commode', expect: 'blocked_toilet' },
  { text: 'Flush tank keeps running and the cistern never stops filling', expect: 'running_toilet' },
  { text: 'Very low water pressure in the shower and taps', expect: 'low_pressure' },
  { text: 'Geyser is leaking water from the bottom pipe', expect: 'geyser_leak' },
  { text: 'Overhead tank is overflowing, the float valve seems stuck', expect: 'tank_overflow' },
  { text: 'Shower mixer is leaking and the hot cold knob is stuck', expect: 'shower_mixer' },
  { text: 'Bad smell coming from the bathroom floor trap', expect: 'sewage_smell' },
  { text: 'No water coming in the taps at all but the motor is running', expect: 'no_water_supply' },
  { text: 'Need to install a new wash basin and fit a tap', expect: 'new_installation' },
  { text: 'Strange banging noise in my pipes', expect: 'general_inspection' },
];

module.exports = { PRICING, ISSUES, FALLBACK, SAMPLES };
