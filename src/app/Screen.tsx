import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Snackbar,
  Stack,
  TextField,
} from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { useMemo, useState } from 'react';

import * as widgets from '../generated/widgets';
import { type Row, rowsFor, TYPES } from './data';

const COLUMNS: Array<GridColDef<Row>> = [
  { field: 'name', headerName: 'Name', width: 150 },
  { field: 'type', headerName: 'Type', width: 100 },
  { field: 'amount', headerName: 'Amount', type: 'number', width: 110 },
  { field: 'date', headerName: 'Date', width: 120 },
  { field: 'owner', headerName: 'Owner', width: 100 },
  { field: 'status', headerName: 'Status', width: 100 },
  { field: 'score', headerName: 'Score', type: 'number', width: 90 },
];

const WIDGETS = Object.values(widgets);

export const Screen = ({
  seed,
  rowCount,
  widgetCount,
}: {
  seed: number;
  rowCount: number;
  widgetCount: number;
}) => {
  const [rows, setRows] = useState(() => rowsFor(seed, rowCount));
  const [search, setSearch] = useState('');
  const [type, setType] = useState('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [savedName, setSavedName] = useState<string | null>(null);

  const visibleRows = useMemo(
    () =>
      rows.filter(
        (row) =>
          row.name.includes(search) && (type === 'all' || row.type === type),
      ),
    [rows, search, type],
  );

  const save = () => {
    setRows((current) => [
      ...current,
      { ...rowsFor(seed, 1)[0], id: current.length, name: newName },
    ]);
    setSavedName(newName);
    setDialogOpen(false);
    setNewName('');
  };

  return (
    <Stack direction="row" spacing={2} sx={{ p: 2 }}>
      <Box sx={{ flex: 1 }}>
        <Stack direction="row" spacing={2} sx={{ mb: 2 }}>
          <TextField
            label="Search"
            size="small"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <FormControl size="small" sx={{ minWidth: 140 }}>
            <InputLabel id={`type-${seed}`}>Type</InputLabel>
            <Select
              labelId={`type-${seed}`}
              label="Type"
              value={type}
              onChange={(event) => setType(event.target.value)}
            >
              <MenuItem value="all">All</MenuItem>
              {TYPES.map((option) => (
                <MenuItem key={option} value={option}>
                  {option}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <Button variant="contained" onClick={() => setDialogOpen(true)}>
            Add
          </Button>
        </Stack>
        <Box sx={{ height: 520 }}>
          <DataGrid rows={visibleRows} columns={COLUMNS} checkboxSelection />
        </Box>
      </Box>
      <Stack spacing={1} sx={{ width: 320, maxHeight: 640, overflow: 'auto' }}>
        {WIDGETS.slice(0, widgetCount).map((Widget, index) => (
          <Widget key={index} seed={seed} />
        ))}
      </Stack>
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)}>
        <DialogTitle>New row</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField
              label="Name"
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
            />
            <DatePicker label="Due date" />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={save}>Save</Button>
        </DialogActions>
      </Dialog>
      <Snackbar
        open={savedName !== null}
        message={`Saved ${savedName}`}
        onClose={() => setSavedName(null)}
      />
    </Stack>
  );
};
