import { User } from '../models/User.js';
import { signToken } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { AUDIT_ACTIONS, ROLES } from '../config/constants.js';
import { logAudit } from '../services/auditService.js';

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email: email.toLowerCase() }).select('+password');

    if (!user || !user.isActive) {
      throw new AppError('Invalid email or password.', 401);
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      throw new AppError('Invalid email or password.', 401);
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = signToken(user);

    await logAudit({
      user,
      action: AUDIT_ACTIONS.USER_LOGIN,
      metadata: { email: user.email },
    });

    res.json({
      success: true,
      message: 'Signed in successfully.',
      token,
      user: user.toSafeJSON(),
    });
  } catch (err) {
    next(err);
  }
}

export async function register(req, res, next) {
  try {
    const { name, email, password, title, department } = req.body;
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      throw new AppError('An account with this email already exists.', 409);
    }

    // Security: self-registration always assigns least-privilege role (advisor).
    // Never trust role supplied in request body.
    const user = await User.create({
      name,
      email: email.toLowerCase(),
      password,
      role: ROLES.ADVISOR,
      title: title || 'Admissions Advisor',
      department: department || 'Admissions',
    });

    const token = signToken(user);

    await logAudit({
      user,
      action: AUDIT_ACTIONS.USER_REGISTERED,
      metadata: { email: user.email, assignedRole: ROLES.ADVISOR },
    });

    res.status(201).json({
      success: true,
      message: 'Account created successfully.',
      token,
      user: user.toSafeJSON(),
    });
  } catch (err) {
    next(err);
  }
}

export async function getMe(req, res) {
  res.json({
    success: true,
    user: req.user.toSafeJSON(),
  });
}
