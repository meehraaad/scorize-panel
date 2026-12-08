import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { ChoiceGroup } from '@/components/ui/Choices';
import { Dialog } from '@/components/ui/Dialog';
import { TextField } from '@/components/ui/TextField';
import { toast } from '@/lib/toast';
import { useCreateKind, type KindStarter, type ServiceKind } from '../../api';

const STARTERS: KindStarter[] = ['empty', 'visa', 'simple'];

/**
 * «خدمت تازه»: a simple service (stages only, no tool) with its name and where its stages start
 * from. Django makes the kind and the starter's stages together; the new kind is then opened.
 */
export function NewKindDialog({
  open,
  onClose,
  onMade,
}: {
  open: boolean;
  onClose: () => void;
  onMade: (kind: ServiceKind) => void;
}) {
  const { t } = useTranslation('supervisor');
  const create = useCreateKind();
  const [name, setName] = useState('');
  const [starter, setStarter] = useState<KindStarter>('empty');
  const [tried, setTried] = useState(false);

  const close = () => {
    setName('');
    setStarter('empty');
    setTried(false);
    onClose();
  };

  const submit = () => {
    setTried(true);
    const value = name.trim();
    if (!value) return;
    create.mutate(
      { name: value, team: 'executive', needs_country: false, is_active: true, starter },
      {
        onSuccess: (data) => {
          // The newest kind of that name: Django puts a new one last.
          const made = data.kinds.filter((kind) => kind.name === value).at(-1);
          toast.success(t('manager.kinds.made', { name: value }));
          close();
          if (made) onMade(made);
        },
        onError: () => toast.error(t('saveError')),
      },
    );
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title={t('manager.kinds.new')}
      subtitle={t('manager.kinds.newText')}
      closeLabel={t('close')}
      size="center"
      footer={
        <Button className="w-full" disabled={create.isPending || !name.trim()} onClick={submit}>
          {t('manager.kinds.make')}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <TextField
          label={t('manager.kinds.name')}
          value={name}
          placeholder={t('manager.kinds.newPlaceholder')}
          onChange={(event) => setName(event.target.value)}
          error={tried && !name.trim() ? t('manager.kinds.nameRequired') : undefined}
        />
        <ChoiceGroup
          legend={t('manager.kinds.starter.legend')}
          look="tiles"
          value={starter}
          onChange={setStarter}
          options={STARTERS.map((value) => ({
            value,
            label: t(`manager.kinds.starter.${value}`),
            hint: t(`manager.kinds.starter.${value}Hint`),
          }))}
        />
      </div>
    </Dialog>
  );
}
