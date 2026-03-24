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
    MIN_SPEED: 1, MAX_SPEED: 7.6,
    MIN_ARMOR: 0, MAX_ARMOR: 0.98,
    MIN_HP: 25, MAX_HP: 15000,
    MIN_DAMAGE: 25, MAX_DAMAGE: 15000,
    MIN_FIRE_RATE: 0.5, MAX_FIRE_RATE: 18,
    MIN_CRIT_MULT: 0, MAX_CRIT_MULT: 10,
    MIN_CRIT_CHANCE: 0, MAX_CRIT_CHANCE: 0.8,
    MIN_REGEN: 0.5, MAX_REGEN: 100,

    SPEED_MULTIPLIER: 60,

    UP_SPEED: 0.02,
    UP_ARMOR: 0.05,
    UP_HP: 25,
    UP_DAMAGE: 25,
    UP_FIRE_RATE: 0.5,
    UP_CRIT_MULT: 0.5,
    UP_CRIT_CHANCE: 0.05,
    UP_REGEN: 0.5,

    SPEED_CHANGE_RATE: 15,

    NPC_RAND_SPEED: { max: 5, step: 1 },
    NPC_RAND_ARMOR: { max: 0.2, step: 0.05 },
    NPC_RAND_HP: { max: 100, step: 25 },
    NPC_RAND_DAMAGE: { max: 100, step: 25 },
    NPC_RAND_FIRE_RATE: { max: 1, step: 0.5 },
    NPC_RAND_CRIT_MULT: { max: 0.2, step: 0.05 },
    NPC_RAND_CRIT_CHANCE:{ max: 0.6, step: 0.01 },
    NPC_RAND_REGEN: { max: 0.6, step: 0.05 },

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

    BULLET_BASE_SPEED: 400,
    BULLET_DAMAGE_SPEED_SCALE: 0.5,
    BULLET_RADIUS: 4,

    TANK_BODY_W: 36,
    TANK_BODY_H: 44,
    TANK_TURRET_R: 10,
    TANK_BARREL_W: 4,
    TANK_BARREL_H: 20,

    XP_THRESHOLD: 1,

    TERRAIN_CHUNK_SIZE: 256,
    TERRAIN_NOISE_SCALE: 0.003,
    TERRAIN_NOISE_OCTAVES: 5,
    TERRAIN_NOISE_PERSISTENCE: 0.5,

    OBS_GRID_CELL: 50,
    OBS_NOISE_SCALE: 0.004,
    OBS_PLACE_THRESHOLD: 0.10,
    OBS_PASSAGE_WIDTH: 2,
    OBS_CLIFF_R: 24,
    OBS_SPATIAL_CELL: 128,
    OBS_SPAWN_CLEAR: 80,

    TREE_HP: 500,
    TREE_MIN_DMG: 0,
    TREE_R: 16,
    TREE_GROW_INTERVAL: 2.0,
    TREE_MAX_COUNT: 600,

    BOX_WOOD_HP: 500,
    BOX_WOOD_MIN_DMG: 0,
    BOX_WOOD_R: 14,
    BOX_IRON_HP: 15000,
    BOX_IRON_MIN_DMG: 500,
    BOX_IRON_R: 16,
    BOX_PLAT_HP: 100000,
    BOX_PLAT_MIN_DMG: 10000,
    BOX_PLAT_R: 18,
    BOX_SPAWN_FAST: 0.5,
    BOX_SPAWN_SLOW: 2.0,

    INVENTORY_START_SLOTS: 1,
    INVENTORY_MAX_SLOTS: 10,
    INVENTORY_SLOT_COST: 20,

    BONUS_SHIELD_WOOD_DUR: 20,
    BONUS_DOUBLE_SHOT_DUR: 20,
    BONUS_MINE_WOOD_DMG: 500,
    BONUS_AUTOAIM_WOOD_DUR: 10,
    BONUS_ROCKET_DMG: 5000,
    BONUS_XP2_DUR: 300,

    BONUS_LASER_MULT: 100,
    BONUS_LASER_DUR: 10,
    BONUS_TRIPLE_SHOT_DUR: 20,
    BONUS_CRIT100_IRON_DUR: 30,
    BONUS_MINE_IRON_DMG: 10000,
    BONUS_SHIELD_IRON_DUR: 30,
    BONUS_XP4_DUR: 300,
    BONUS_BOUNCE_IRON_COUNT: 3,
    BONUS_BOUNCE_IRON_DUR: 10,

    BONUS_MIRROR_DUR: 30,
    BONUS_MINE_PLAT_DMG: 50000,
    BONUS_TRIPLE_AUTOAIM_DUR: 20,
    BONUS_CRIT100_PLAT_DUR: 30,
    BONUS_GAMMA_MULT: 10,
    BONUS_GAMMA_DUR: 15,
    BONUS_XP8_DUR: 300,
    BONUS_BOUNCE_PLAT_COUNT: 5,
    BONUS_BOUNCE_PLAT_DUR: 20,
};

CONST.BOUNDED_STATS = ['armor','critMult','fireRate','speed','critChance','regen'];

// *** USE var INSTEAD OF const TO GUARANTEE GLOBAL SCOPE IN NON-MODULE SCRIPTS ***

var BonusType = {
    SHIELD_WOOD:    'shield_wood',
    DOUBLE_SHOT:    'double_shot',
    MINE_WOOD:      'mine_wood',
    AUTOAIM_WOOD:   'autoaim_wood',
    ROCKET:         'rocket',
    XP2:            'xp2',
    LASER:          'laser',
    TRIPLE_SHOT:    'triple_shot',
    CRIT100_IRON:   'crit100_iron',
    MINE_IRON:      'mine_iron',
    SHIELD_IRON:    'shield_iron',
    XP4:            'xp4',
    BOUNCE_IRON:    'bounce_iron',
    MIRROR:         'mirror',
    MINE_PLAT:      'mine_plat',
    TRIPLE_AUTOAIM: 'triple_autoaim',
    CRIT100_PLAT:   'crit100_plat',
    GAMMA:          'gamma',
    XP8:            'xp8',
    BOUNCE_PLAT:    'bounce_plat',
};

var BonusDefs = {};
BonusDefs[BonusType.SHIELD_WOOD]    = { name: 'Shield',        desc: '20s shield',             color: '#44aaff', tier: 'wood' };
BonusDefs[BonusType.DOUBLE_SHOT]    = { name: 'Double Shot',   desc: 'Double shot 20s',        color: '#ffaa44', tier: 'wood' };
BonusDefs[BonusType.MINE_WOOD]      = { name: 'Mine 500',      desc: '500 dmg mine',           color: '#ff4444', tier: 'wood' };
BonusDefs[BonusType.AUTOAIM_WOOD]   = { name: 'Auto-Aim',      desc: '10s auto-aim',           color: '#44ff88', tier: 'wood' };
BonusDefs[BonusType.ROCKET]         = { name: 'Rocket',        desc: '5000 dmg first shot',    color: '#ff8844', tier: 'wood' };
BonusDefs[BonusType.XP2]            = { name: 'XP x2',         desc: 'XP x2 for 5min',         color: '#88ff44', tier: 'wood' };
BonusDefs[BonusType.LASER]          = { name: 'Laser',         desc: 'x100 dmg shot',          color: '#ff44ff', tier: 'iron' };
BonusDefs[BonusType.TRIPLE_SHOT]    = { name: 'Triple Shot',   desc: 'Triple shot 20s',        color: '#ffcc44', tier: 'iron' };
BonusDefs[BonusType.CRIT100_IRON]   = { name: '100% Crit',     desc: '100% crit 30s',          color: '#ff4488', tier: 'iron' };
BonusDefs[BonusType.MINE_IRON]      = { name: 'Mine 10K',      desc: '10000 dmg mine',         color: '#ff6644', tier: 'iron' };
BonusDefs[BonusType.SHIELD_IRON]    = { name: 'Iron Shield',   desc: '30s shield',             color: '#4488ff', tier: 'iron' };
BonusDefs[BonusType.XP4]            = { name: 'XP x4',         desc: 'XP x4 for 5min',         color: '#88ffaa', tier: 'iron' };
BonusDefs[BonusType.BOUNCE_IRON]    = { name: 'Bounce x3',     desc: '3 ricochets 10s',        color: '#44ffff', tier: 'iron' };
BonusDefs[BonusType.MIRROR]         = { name: 'Mirror Shield', desc: 'Reflect 30s',            color: '#cc44ff', tier: 'plat' };
BonusDefs[BonusType.MINE_PLAT]      = { name: 'Mine 50K',      desc: '50000 dmg mine',         color: '#ff2222', tier: 'plat' };
BonusDefs[BonusType.TRIPLE_AUTOAIM] = { name: 'Triple+Aim',   desc: 'Triple+auto 20s',        color: '#ffdd44', tier: 'plat' };
BonusDefs[BonusType.CRIT100_PLAT]   = { name: '100% Crit+',   desc: '100% crit 30s',          color: '#ff44aa', tier: 'plat' };
BonusDefs[BonusType.GAMMA]          = { name: 'Gamma Shot',    desc: 'x10 through walls 15s',  color: '#44ff44', tier: 'plat' };
BonusDefs[BonusType.XP8]            = { name: 'XP x8',         desc: 'XP x8 for 5min',         color: '#aaffaa', tier: 'plat' };
BonusDefs[BonusType.BOUNCE_PLAT]    = { name: 'Bounce x5',     desc: '5 ricochets 20s',        color: '#44ddff', tier: 'plat' };

var WOOD_BONUSES = [BonusType.SHIELD_WOOD, BonusType.DOUBLE_SHOT, BonusType.MINE_WOOD, BonusType.AUTOAIM_WOOD, BonusType.ROCKET, BonusType.XP2];
var IRON_BONUSES = [BonusType.LASER, BonusType.TRIPLE_SHOT, BonusType.CRIT100_IRON, BonusType.MINE_IRON, BonusType.SHIELD_IRON, BonusType.XP4, BonusType.BOUNCE_IRON];
var PLAT_BONUSES = [BonusType.MIRROR, BonusType.MINE_PLAT, BonusType.TRIPLE_AUTOAIM, BonusType.CRIT100_PLAT, BonusType.GAMMA, BonusType.XP8, BonusType.BOUNCE_PLAT];
