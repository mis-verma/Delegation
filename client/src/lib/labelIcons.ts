import {
  Bell, Building2, Calculator, Calendar, Camera, Car, ChartColumn, Clipboard, Clock, Coffee, CreditCard, Crown, Droplet, File, Flag, Flame, Gem, Gift,
  Hammer, Heart, IndianRupee, Key, Lightbulb, Lock, Mail, Map as MapIcon, Megaphone, MessageCircle, Monitor, Package, Paintbrush, Phone, Plane, Plug, Receipt,
  Shield, ShoppingCart, Sparkles, Star, Store, Tag, TriangleAlert, Truck, User, Users, Wifi, Wrench, Zap, type LucideIcon,
} from 'lucide-react';

interface LabelIcon {
  key: string;
  name: string;
  icon: LucideIcon;
  /** Words in a label's name that make this icon the one offered first. */
  words?: string;
}

/** The server accepts the same keys: server/src/modules/tags/labelIcons.ts. */
export const LABEL_ICONS: readonly LabelIcon[] = [
  { key: 'tag', name: 'Tag', icon: Tag },
  { key: 'star', name: 'Star', icon: Star, words: 'vip important' },
  { key: 'flag', name: 'Flag', icon: Flag, words: 'priority' },
  { key: 'bell', name: 'Bell', icon: Bell, words: 'reminder reminders followup' },
  { key: 'alert', name: 'Warning', icon: TriangleAlert, words: 'issue issues complaint complaints problem' },
  { key: 'flame', name: 'Fire', icon: Flame, words: 'urgent fire' },
  { key: 'zap', name: 'Lightning', icon: Zap, words: 'electric electrical electricity power light lights' },
  { key: 'lightbulb', name: 'Idea', icon: Lightbulb, words: 'idea ideas' },
  { key: 'wrench', name: 'Repair', icon: Wrench, words: 'repair repairs maintenance service conditioning conditioner' },
  { key: 'hammer', name: 'Build', icon: Hammer, words: 'construction civil carpenter furniture' },
  { key: 'plug', name: 'Plug', icon: Plug, words: 'plug wiring' },
  { key: 'monitor', name: 'Computer', icon: Monitor, words: 'it computer software system website' },
  { key: 'camera', name: 'Camera', icon: Camera, words: 'cctv camera photo photos photography' },
  { key: 'wifi', name: 'Internet', icon: Wifi, words: 'internet wifi network' },
  { key: 'phone', name: 'Phone', icon: Phone, words: 'call calls phone calling' },
  { key: 'message', name: 'Message', icon: MessageCircle, words: 'whatsapp message messages chat' },
  { key: 'mail', name: 'Mail', icon: Mail, words: 'email mail courier' },
  { key: 'users', name: 'Team', icon: Users, words: 'hr team staff customers customer hiring' },
  { key: 'user', name: 'Person', icon: User, words: 'personal' },
  { key: 'store', name: 'Store', icon: Store, words: 'store showroom shop' },
  { key: 'building', name: 'Building', icon: Building2, words: 'office building' },
  { key: 'truck', name: 'Delivery', icon: Truck, words: 'delivery transport dispatch' },
  { key: 'package', name: 'Package', icon: Package, words: 'stock inventory packing packaging' },
  { key: 'cart', name: 'Purchase', icon: ShoppingCart, words: 'purchase order orders buying vendor' },
  { key: 'gem', name: 'Jewellery', icon: Gem, words: 'jewellery jewelry diamond diamonds gold silver' },
  { key: 'crown', name: 'Crown', icon: Crown, words: 'premium' },
  { key: 'gift', name: 'Gift', icon: Gift, words: 'gift gifts offer scheme festival' },
  { key: 'megaphone', name: 'Marketing', icon: Megaphone, words: 'marketing advertising ads campaign social' },
  { key: 'rupee', name: 'Money', icon: IndianRupee, words: 'payment payments money salary expense expenses cash' },
  { key: 'receipt', name: 'Bill', icon: Receipt, words: 'bill bills billing invoice gst tax' },
  { key: 'card', name: 'Card', icon: CreditCard, words: 'bank card loan' },
  { key: 'calculator', name: 'Accounts', icon: Calculator, words: 'accounts accounting finance' },
  { key: 'file', name: 'Document', icon: File, words: 'document documents paper paperwork' },
  { key: 'clipboard', name: 'Clipboard', icon: Clipboard, words: 'audit inspection checklist' },
  { key: 'chart', name: 'Report', icon: ChartColumn, words: 'report reports sales data' },
  { key: 'calendar', name: 'Calendar', icon: Calendar, words: 'event events meeting meetings' },
  { key: 'clock', name: 'Clock', icon: Clock, words: 'pending attendance' },
  { key: 'plane', name: 'Travel', icon: Plane, words: 'travel trip flight' },
  { key: 'car', name: 'Car', icon: Car, words: 'car vehicle fuel' },
  { key: 'map', name: 'Map', icon: MapIcon, words: 'visit visits location' },
  { key: 'key', name: 'Key', icon: Key, words: 'key keys locker access' },
  { key: 'lock', name: 'Lock', icon: Lock, words: 'private confidential' },
  { key: 'shield', name: 'Security', icon: Shield, words: 'security safety insurance legal compliance' },
  { key: 'sparkles', name: 'Sparkles', icon: Sparkles, words: 'new cleaning housekeeping' },
  { key: 'brush', name: 'Design', icon: Paintbrush, words: 'design display paint' },
  { key: 'droplet', name: 'Water', icon: Droplet, words: 'water plumbing' },
  { key: 'coffee', name: 'Tea and food', icon: Coffee, words: 'tea pantry food canteen refreshment' },
  { key: 'heart', name: 'Heart', icon: Heart, words: 'care health' },
];

const BY_KEY = new Map(LABEL_ICONS.map((entry) => [entry.key, entry]));
const BY_WORD = new Map(LABEL_ICONS.flatMap((entry) => (entry.words ?? '').split(' ').filter(Boolean).map((word) => [word, entry.key] as const)));

/** The icon a label is drawn with. One without its own keeps the plain tag. */
export const labelIconOf = (tag: { icon?: string | null }): LucideIcon => BY_KEY.get(tag.icon ?? '')?.icon ?? Tag;

export const suggestedLabelIcon = (name: string): string => {
  for (const word of name.toLowerCase().split(/[^a-z]+/)) {
    const key = BY_WORD.get(word);
    if (key) return key;
  }
  return 'tag';
};

/** A ticket category shows the icon picked for it, or the one its name suggests. */
export const categoryIconOf = ({ name, icon }: { name: string; icon?: string | null }): LucideIcon => labelIconOf({ icon: icon ?? suggestedLabelIcon(name) });
