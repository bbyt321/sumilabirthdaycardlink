// Bundled GLBs. Bone keys are animation roles, values are names in the exported rig.
// Socket offsets are in metres, with +Y up and +Z forward. Angles are radians.
export const assets = {
  player: {
    samoyed: {
      url: new URL('../../assets/models/operation/samoyed.glb', import.meta.url).href,
      scale: 1, yaw: 0,
      bones: {
        Root: 'Root', Head: 'Head', Jaw: 'Jaw', Tail: 'Tail', TailTip: 'TailTip',
        FrontL: 'FrontL', FrontLElbow: 'FrontLElbow', FrontLPaw: 'FrontLPaw',
        FrontR: 'FrontR', FrontRElbow: 'FrontRElbow', FrontRPaw: 'FrontRPaw',
        RearL: 'RearL', RearLHock: 'RearLHock', RearLPaw: 'RearLPaw',
        RearR: 'RearR', RearRHock: 'RearRHock', RearRPaw: 'RearRPaw',
      },
      backpack: {position: [0, .437, -.039], scale: 1.16},
      accessories: {
        hat: {position: [0, .147, .057], scale: .074},
        heartSunglasses: {position: [0, .092, .157], scale: .096},
        winterScarf: {position: [0, .433, .163], scale: .153},
        miniCape: {position: [0, .389, .107], scale: .166},
      },
    },
    shark: {
      url: new URL('../../assets/models/blahaj.glb', import.meta.url).href,
      scale: 1, yaw: 0,
      bones: {Root: 'Root', Spine: 'Spine', Tail: 'Tail', Fluke: 'Fluke', FinL: 'FinL', FinR: 'FinR'},
      backpack: {position: [0, .203, .096], scale: 1},
    },
  },
  // Seats use the player's heading after main.js applies the vehicle's quarter turn.
  // The taxi driver leans out of the side window and the boat helm sits on the upper deck.
  rides: {
    car: {url: null, seat: [-.335, 1.026, -.062], scale: 1},
    taxi: {url: null, seat: [-.689, .975, .058], scale: .73},
    scooter: {url: null, seat: [0, .916, .002], scale: 1.07},
    boat: {url: null, seat: [-.417, 1.242, .116], scale: 1.12},
    patrolCar: null, patrolBoat: null, cakeVan: null, drone: null,
  },
  // Empty slots use the existing procedural actors and seasonal props.
  police: {kappa: null},
  people: {walkers: [], drivers: []},
  props: {
    birthday: {shore: null, sea: null, flat: null},
    nye: {shore: null, sea: null, flat: null},
    lny: {shore: null, sea: null, flat: null},
    easter: {shore: null, sea: null, flat: null},
    dragonBoat: {shore: null, sea: null, flat: null},
    midAutumn: {shore: null, sea: null, flat: null},
    christmas: {shore: null, sea: null, flat: null},
  },
};
