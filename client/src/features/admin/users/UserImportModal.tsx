import { useState } from 'react';
import { Building2, Download, Mail, Store, UserRound } from 'lucide-react';
import { Button, IconChip } from '../../../components';
import { ImportFooter, ImportModal, ImportIssue, ImportNote, ImportPickBar, ImportPickRow, ImportResult, ImportUpload, type SheetColumn } from '../../../components/importDialog';
import { csvBlob, downloadBlob } from '../../../lib/exportTable';
import type { UserImportPreview, UserImportResult, UserImportRow } from '../../../api/admin';
import { useImportUsersMutation, useUserImportPreviewMutation } from '../hook';
import { ToggleField, ToggleList } from './FormField';
import { ROLE_LABEL } from './userImportDisplay';

interface UserImportModalProps {
  onClose: () => void;
}

type Draft = UserImportRow & { include: boolean; problem: string | null };
type Loaded = Omit<UserImportPreview, 'rows'> & { rows: Draft[]; fileName: string };

const COLUMNS: readonly SheetColumn[] = [
  { name: 'Name', required: true, help: 'Or use First name and Last name' },
  { name: 'Email', required: true, help: 'Their login. Must be new' },
  { name: 'Role', required: false, help: 'User, Agent, Manager, Senior or Approval manager. Empty = User' },
  { name: 'Department', required: false, help: 'Must match an existing department' },
  { name: 'Store', required: false, help: 'Must match an existing store' },
  { name: 'Phone', required: false, help: '10 to 15 digits' },
  { name: 'Gender', required: false, help: 'Female or Male' },
];

const downloadTemplate = () =>
  downloadBlob(
    csvBlob([
      ['Name', 'Email', 'Role', 'Department', 'Store', 'Phone', 'Gender'],
      ['Asha Verma', 'asha@example.com', 'User', 'Sales', 'Solan', '9876543210', 'Female'],
      ['Ravi Kumar', 'ravi@example.com', 'Manager', 'Accounts', 'Rohru', '', 'Male'],
    ]),
    'people-import-template.csv',
  );

const problemOf = (row: UserImportRow): string | null => {
  if (!row.firstName) return 'Name is missing';
  if (!row.email) return 'Email is missing';
  if (row.emailInvalid) return 'Email is not valid';
  if (row.alreadyExists) return 'Already has an account';
  if (row.duplicateInFile) return 'Email appears twice in the file';
  if (row.phoneInvalid) return `Phone "${row.phoneText}" is not valid`;
  if (row.departmentShared) return `Several stores have "${row.departmentText}". Fill in the Store column`;
  if (row.departmentText && !row.departmentId) return `No department called "${row.departmentText}"`;
  if (row.storeText && !row.storeId) return `No store called "${row.storeText}"`;
  if (!row.roleMatched) return `Role "${row.roleText}" is not recognised`;
  return null;
};

const fullName = (row: UserImportRow) => `${row.firstName}${row.lastName ? ` ${row.lastName}` : ''}`;

export const UserImportModal = ({ onClose }: UserImportModalProps) => {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [result, setResult] = useState<UserImportResult | null>(null);
  const [sendSetupCode, setSendSetupCode] = useState(true);
  const previewMut = useUserImportPreviewMutation();
  const importMut = useImportUsersMutation();

  const readFile = (file: File) => {
    previewMut.mutate(file, {
      onSuccess: (data) => setLoaded({
        ...data,
        fileName: file.name,
        rows: data.rows.map((r) => {
          const problem = problemOf(r);
          return { ...r, problem, include: !problem };
        }),
      }),
    });
  };

  const rows = loaded?.rows ?? [];
  const chosen = rows.filter((r) => r.include);
  const blocked = rows.filter((r) => r.problem).length;

  const toggle = (rowIndex: number) =>
    setLoaded((prev) => prev && { ...prev, rows: prev.rows.map((r) => (r.rowIndex === rowIndex && !r.problem ? { ...r, include: !r.include } : r)) });
  const setAll = (include: boolean) =>
    setLoaded((prev) => prev && { ...prev, rows: prev.rows.map((r) => (r.problem ? r : { ...r, include })) });

  const submit = () => {
    if (!chosen.length) return;
    importMut.mutate(
      {
        users: chosen.map((r) => ({ rowIndex: r.rowIndex, email: r.email, firstName: r.firstName, lastName: r.lastName, role: r.role, departmentId: r.departmentId, storeId: r.storeId, phone: r.phone, gender: r.gender })),
        sendSetupCode,
      },
      { onSuccess: setResult },
    );
  };

  const description = loaded ? loaded.fileName : 'Upload a CSV or Excel (.xlsx) file. You check every row before anyone is added.';
  const reviewFooter = loaded ? (
    <ImportFooter
      onBack={() => setLoaded(null)}
      label={chosen.length ? `Add ${chosen.length} ${chosen.length === 1 ? 'person' : 'people'}` : 'Nobody to add'}
      onSubmit={submit}
      disabled={!chosen.length}
      isPending={importMut.isPending}
    />
  ) : undefined;

  return (
    <ImportModal
      onClose={onClose}
      title="Add people from a file"
      description={result ? 'Import finished' : description}
      step={result ? 2 : loaded ? 1 : 0}
      size="xl"
      dirty={!!loaded && !result}
      footer={result ? <Button onClick={onClose} className="max-sm:h-11 max-sm:w-full">Done</Button> : reviewFooter}
    >
      {!loaded && (
        <ImportUpload
          onFile={readFile}
          reading={previewMut.isPending}
          limit="up to 300 people"
          columns={COLUMNS}
          note="Admin, Owner and PC accounts can not be added here. Everyone starts with a temporary password they must change."
          actions={(
            <Button variant="outline" size="sm" onClick={downloadTemplate}>
              <Download size={16} aria-hidden="true" />
              Download template
            </Button>
          )}
        />
      )}

      {result && (
        <ImportResult
          created={result.created}
          title={`${result.created} ${result.created === 1 ? 'person' : 'people'} added`}
          detail={sendSetupCode
            ? `${result.setupCodesSent} got a code by email to set their password.`
            : 'No emails were sent. Use "Send setup code" on each person when they should log in.'}
          failed={result.failed.map((f) => ({ key: f.rowIndex, label: `Row ${f.rowIndex}, ${f.email}`, message: f.reason }))}
        />
      )}

      {loaded && !result && (
        <div className="flex flex-col gap-3">
          <ImportPickBar
            picked={chosen.length}
            total={rows.length}
            pickable={rows.length - blocked}
            issue={blocked > 0 ? { tone: 'fix', text: `${blocked} can not be added` } : null}
            onPickAll={setAll}
          />

          <ToggleList>
            <ToggleField
              id="import-send-setup-code"
              icon={Mail}
              label="Email each person a setup code"
              description="They use it to set their own password."
              checked={sendSetupCode}
              onChange={setSendSetupCode}
            />
          </ToggleList>

          {(loaded.truncated || loaded.skippedEmpty > 0 || loaded.unknownColumns.length > 0) && (
            <ImportNote>
              {loaded.truncated && 'Only the first 300 rows are shown. Split the file to add the rest. '}
              {loaded.skippedEmpty > 0 && `${loaded.skippedEmpty} empty ${loaded.skippedEmpty === 1 ? 'row was' : 'rows were'} skipped. `}
              {loaded.unknownColumns.length > 0 && `Ignored columns: ${loaded.unknownColumns.join(', ')}.`}
            </ImportNote>
          )}

          <ul className="flex flex-col gap-2" aria-label="People in your file">
            {rows.map((row) => (
              <ImportPickRow key={row.rowIndex} picked={row.include} blocked={!!row.problem} onPick={() => toggle(row.rowIndex)}>
                <span className="flex min-w-0 flex-col">
                  <span className="line-clamp-1 t-card font-display font-semibold text-text">{fullName(row) || 'No name'}</span>
                  <span className="line-clamp-1 t-meta break-all text-text-muted">{row.email || 'No email'}</span>
                </span>
                <span className="flex flex-wrap items-center gap-1.5">
                  <IconChip icon={UserRound} tone="bg-primary-600" label={ROLE_LABEL[row.role]} />
                  {row.departmentId && <IconChip icon={Building2} tone="bg-coral-500" label={row.departmentText ?? ''} />}
                  {row.storeId && <IconChip icon={Store} tone="bg-info" label={row.storeText ?? ''} />}
                </span>
                {row.problem && <ImportIssue tone="fix">Row {row.rowIndex}: {row.problem}</ImportIssue>}
              </ImportPickRow>
            ))}
          </ul>
        </div>
      )}
    </ImportModal>
  );
};
