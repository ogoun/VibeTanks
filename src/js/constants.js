const CONST = {
    // --- World ---
    WORLD_MULTIPLIER: 10,
    GRID_SIZE: 100,

    // --- Tank defaults (start values) ---
    START_SPEED: 1,
    START_ARMOR: 0,
    START_HP: 100,
    START_DAMAGE: 25,
    START_FIRE_RATE: 0.5,
    START_CRIT_MULT: 0,
    START_CRIT_CHANCE: 0,
    START_REGEN: 0.5,

    // --- Stat bounds ---
    MIN_SPEED: 1,
    MAX_SPEED: 7.6,
    MIN_ARMOR: 0,
    MAX_ARMOR: 0.98,
    MIN_HP: 25,
    MAX_HP: 15000,
    MIN_DAMAGE: 25,
    MAX_DAMAGE: 15000,
    MIN_FIRE_RATE: 0.5,
    MAX_FIRE_RATE: 18,
    MIN_CRIT_MULT: 0,
    MAX_CRIT_MULT: 10,
    MIN_CRIT_CHANCE: 0,
    MAX_CRIT_CHANCE: 0.8,
    MIN_REGEN: 0.5,
    MAX_REGEN: 100,

    // --- Speed multiplier: 1 speed unit = this many px/sec ---
    SPEED_MULTIPLIER: 60,

    // --- Upgrade per skill point ---
    UP_SPEED: 0.02,
    UP_ARMOR: 0.05,
    UP_HP: 25,
    UP_DAMAGE: 25,
    UP_FIRE_RATE: 0.5,
    UP_CRIT_MULT: 0.5,
    UP_CRIT_CHANCE: 0.05,
    UP_REGEN: 0.5,

    // --- Speed control (Ctrl / Shift) ---
    SPEED_CHANGE_RATE: 15,

    // --- NPC random stat reduction ranges ---
    NPC_RAND_SPEED:      { max: 5,   step: 1    },
    NPC_RAND_ARMOR:      { max: 0.2, step: 0.05 },
    NPC_RAND_HP:         { max: 100, step: 25   },
    NPC_RAND_DAMAGE:     { max: 100, step: 25   },
    NPC_RAND_FIRE_RATE:  { max: 1,   step: 0.5  },
    NPC_RAND_CRIT_MULT:  { max: 0.2, step: 0.05 },
    NPC_RAND_CRIT_CHANCE:{ max: 0.6, step: 0.01 },
    NPC_RAND_REGEN:      { max: 0.6, step: 0.05 },

    // --- NPC ---
    MAX_NPC: 300,
    INITIAL_NPC: 80,
    NPC_SPAWN_INTERVAL: 0.4,
    NPC_VISION_RANGE: 1600,
    NPC_VISION_HALF_ANGLE: Math.PI / 4,
    NPC_AGGRO_PLAYER_RANGE: 300,
    NPC_FIRE_AIM_TOLERANCE: 0.3,
    NPC_HIT_MEMORY_DURATION: 4.0,
    NPC_ALERT_TURN_SPEED: 6.0,
    NPC_PLAYER_GRAVITY: 0.15,

    // --- Bullet ---
    BULLET_BASE_SPEED: 400,
    BULLET_DAMAGE_SPEED_SCALE: 0.5,
    BULLET_RADIUS: 4,

    // --- Tank drawing sizes ---
    TANK_BODY_W: 36,
    TANK_BODY_H: 44,
    TANK_TURRET_R: 10,
    TANK_BARREL_W: 4,
    TANK_BARREL_H: 20,

    // --- XP ---
    XP_THRESHOLD: 1,

    // --- Terrain generation ---
    TERRAIN_CHUNK_SIZE: 256,
    TERRAIN_NOISE_SCALE: 0.003,
    TERRAIN_NOISE_OCTAVES: 5,
    TERRAIN_NOISE_PERSISTENCE: 0.5,

    // --- Obstacles ---
    OBS_GRID_CELL: 50,
    OBS_NOISE_SCALE: 0.004,
    OBS_PLACE_THRESHOLD: 0.10,
    OBS_TYPE_WOOD_MAX:  0.25,
    OBS_TYPE_STONE_MAX: 0.50,
    OBS_TYPE_METAL_MAX: 0.75,
    OBS_PASSAGE_WIDTH: 2,
    OBS_WOOD_HITS: 5,
    OBS_STONE_HITS: 5,
    OBS_METAL_HITS: 5,
    OBS_WOOD_MIN_DMG: 0,
    OBS_STONE_MIN_DMG: 1000,
    OBS_METAL_MIN_DMG: 10000,
    OBS_WOOD_R: 18,
    OBS_STONE_R: 22,
    OBS_METAL_R: 20,
    OBS_CLIFF_R: 24,
    OBS_SPATIAL_CELL: 128,
    OBS_SPAWN_CLEAR: 80,
};
CONST.BOUNDED_STATS = ['armor','critMult','fireRate','speed','critChance','regen'];
