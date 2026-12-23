import { Button } from '../../components';

/** Opens the rest of a section that shows its first nine cards. */
export const ShowRest = ({ hidden, onShow }: { hidden: number; onShow: () => void }) =>
  hidden > 0 ? (
    <Button
      variant="ghost"
      size="sm"
      className="w-full rounded-none max-md:border-t max-md:border-border/50 md:mx-auto md:w-auto md:rounded-xl pointer-coarse:h-11"
      onClick={onShow}
    >
      Show {hidden} more
    </Button>
  ) : null;
