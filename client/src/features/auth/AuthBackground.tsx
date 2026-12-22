import { CheckSquare, TicketCheck, ClipboardCheck, type LucideIcon } from "lucide-react";

const HIGHLIGHTS: { icon: LucideIcon; text: string }[] = [
    { icon: ClipboardCheck, text: 'Fill your checklists, with photos where they are needed' },
    { icon: TicketCheck, text: 'Follow a ticket from raised to closed' },
    { icon: CheckSquare, text: 'See what is assigned to you and when it is due' },
];

export const AuthBackground = () => (
    <div className="flex w-full flex-col gap-6">
        <p className="max-w-md font-display text-3xl font-semibold leading-tight tracking-tight text-balance text-text">
            Today&rsquo;s checklists, tickets and delegations for your store.
        </p>
        <ul className="flex flex-col gap-3">
            {HIGHLIGHTS.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-3 text-base text-text-secondary">
                    <Icon size={18} className="text-text-muted" aria-hidden="true" />
                    {text}
                </li>
            ))}
        </ul>
    </div>
);
