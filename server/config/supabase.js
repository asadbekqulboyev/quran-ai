'use strict';

require('dotenv').config();

const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    'SUPABASE_URL va SUPABASE_ANON_KEY .env faylida ko\'lishi shart! ' +
    '.env.example faylga qarang.'
  );
}

// Supabase client — butun ilova bo'yicha bitta instance
const supabase = createClient(supabaseUrl, supabaseKey);

module.exports = supabase;
