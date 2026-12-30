import { DialogueLine } from './types';

export const ARENA_HALF_WIDTH = 760;
export const GROUND_Y = 0;

// Physics constants (shared between trajectory preview and real projectile!)
export const GRAVITY = 2150;
export const STONE_GRAVITY = 1080;

export const PLAYER_SPEED = 415;
export const PLAYER_ACCEL_GROUND = 3600;
export const PLAYER_DECEL_GROUND = 3200;
export const PLAYER_ACCEL_AIR = 2400;
export const PLAYER_DECEL_AIR = 900;
export const PLAYER_JUMP_VELOCITY = -790;
export const PLAYER_JUMP_CUT = 0.48;
export const PLAYER_ROLL_SPEED = 690;
export const PLAYER_ROLL_DURATION = 0.34;
export const PLAYER_ROLL_IFRAMES = 0.29;
export const PLAYER_ROLL_COST = 28;
export const PLAYER_ROLL_COOLDOWN = 0.46;

export const SLING_MIN_SPEED = 560;
export const SLING_MAX_SPEED = 1180;
export const SLING_SWEET_START = 0.66;
export const SLING_SWEET_END = 1.04;
export const SLING_OVERCHARGE_END = 1.38;

export const HITSTOP_CRIT = 0.055;
export const HITSTOP_GOLIATH_HEAD = 0.085;
export const HITSTOP_DECISIVE_CLIMAX = 0.30;
export const HITSTOP_STAFF = 0.032;
export const HITSTOP_SLAM = 0.045;
export const HITSTOP_PERFECT_DODGE = 0.04;

export const PROLOGUE_DIALOGUE: DialogueLine[] = [
  {
    speaker: 'Davi',
    text: 'O sol já desce sobre as pastagens de Belém. Preciso manter cada ovelha segura perto do ribeiro.',
    hint: 'A / D ou Setas para mover · W / Espaço para pular',
  },
  {
    speaker: 'Davi',
    text: 'Escute... o rebanho está assustado! Um leão e um urso desceram da colina atrás das ovelhas.',
    hint: 'J golpeia com o cajado · Shift / K rola com invencibilidade',
  },
  {
    speaker: 'Davi',
    text: 'Não deixarei que levem o rebanho de meu pai. Cinco pedras lisas do ribeiro bastam quando a mão tem fé!',
    hint: 'Segure Mouse ou L para girar a funda — solte no brilho dourado para um Crítico!',
  },
];

export const CHAPTER_INTRO_TEXT = {
  CHEFE_1_LEAO_URSO: {
    title: 'Pastagens de Belém',
    subtitle: 'O Leão e o Urso',
  },
  CHEFE_2_JUIZES: {
    title: 'Vale dos Juízes',
    subtitle: 'O Comandante Filisteu',
  },
  CHEFE_3_GOLIAS: {
    title: 'Vale de Elá',
    subtitle: 'Golias de Gate',
  },
} as const;

export const BLESSINGS: {
  id: 'PEDRAS_LISAS' | 'AGILIDADE_PASTOR' | 'FE_INABALAVEL';
  title: string;
  subtitle: string;
  effect: string;
  statLabel: string;
}[] = [
  {
    id: 'PEDRAS_LISAS',
    title: '5 Pedras Lisas do Ribeiro',
    subtitle: 'Precisão de Fundeiro',
    effect: 'Aumenta o dano crítico e acertos no ponto fraco da cabeça, e acelera a recarga automática das pedras.',
    statLabel: '+35% dano crítico · -20% recarga',
  },
  {
    id: 'AGILIDADE_PASTOR',
    title: 'Agilidade do Pastor',
    subtitle: 'Passos Leves',
    effect: 'Reduz o custo de estamina da esquiva, acelera a recuperação e aumenta a velocidade de corrida de Davi.',
    statLabel: '-30% custo estamina · +12% velocidade',
  },
  {
    id: 'FE_INABALAVEL',
    title: 'Fé Inabalável',
    subtitle: 'Escudo do Espírito',
    effect: 'Aumenta a vida máxima, recupera imediatamente a saúde e amplia a janela de invencibilidade ao rolar.',
    statLabel: '+20 HP máx. · Cura · +0,10s invenc.',
  },
];

export const GOLIATH_DIALOGUE: DialogueLine[] = [
  {
    speaker: 'Rei Saul',
    text: 'Você é apenas um jovem, e ele é homem de guerra desde a mocidade. Vista a minha túnica de bronze, o capacete e a couraça.',
  },
  {
    speaker: 'Davi',
    text: 'O mesmo Senhor que me livrou das garras do leão e do urso me livrará deste filisteu. Não posso ir preso neste bronze.',
    hint: 'Escolha como Davi entrará no Vale de Elá',
  },
];

export const GOLIATH_ARMOR_TEST_LINE: DialogueLine = {
  speaker: 'Davi',
  text: 'Tentei andar com a armadura... é pesada demais e me tira a agilidade! Vou entrar apenas com meu cajado, minha funda e cinco pedras lisas do ribeiro.',
  hint: 'Na batalha: mire na testa brilhante quando Golias abrir a guarda!',
};
